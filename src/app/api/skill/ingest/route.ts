import { NextRequest, NextResponse } from 'next/server';
import { and, eq, inArray, or } from 'drizzle-orm';
import { exploredVacancies, getDb, searchRuns, users, vacancies } from '@/db';
import {
  VacancyTier,
  collectIngestCandidateKeys,
  countActiveSearchAuditPortals,
  deduplicateIngestCandidates,
  type RawVacancyInput,
} from '@/domain';
import { requireSkillApiKey } from '@/lib/http';
import {
  getColombiaDateStr,
  normalizeCompanyTitle,
  normalizeDateToIso,
  normalizeUrl,
} from '@/lib/normalize';
import { sendNewVacanciesPush } from '@/lib/push';

export async function POST(req: NextRequest) {
  const apiKeyError = requireSkillApiKey(req);
  if (apiKeyError) return apiKeyError;

  let body: {
    candidate?: string;
    candidateSlug?: string;
    dateStr?: string;
    top3?: RawVacancyInput[];
    alternatives?: RawVacancyInput[];
    explored?: RawVacancyInput[];
    searchAudit?: unknown[];
    roadmap?: Record<string, unknown>;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const slug = String(body.candidate || body.candidateSlug || '').trim().toLowerCase();
  if (!slug) {
    return NextResponse.json({ error: 'Campo candidate requerido' }, { status: 400 });
  }

  const db = getDb();
  const [user] = await db.select().from(users).where(eq(users.slug, slug)).limit(1);
  if (!user) {
    return NextResponse.json({ error: `Candidato '${slug}' no encontrado` }, { status: 404 });
  }

  const dateStr = normalizeDateToIso(String(body.dateStr || getColombiaDateStr()).trim());
  const top3 = Array.isArray(body.top3) ? body.top3 : [];
  const alternatives = Array.isArray(body.alternatives) ? body.alternatives : [];
  const explored = Array.isArray(body.explored) ? body.explored : [];
  const searchAudit = Array.isArray(body.searchAudit) ? body.searchAudit : [];
  const roadmap =
    body.roadmap && typeof body.roadmap === 'object' ? body.roadmap : {};

  // Prepare candidate batch keys first so we ONLY query matching keys in DB (O(k) vs O(N))
  const { candidates, batchUrls, batchCompanyTitles } = collectIngestCandidateKeys({
    top3,
    alternatives,
    dateStr,
    normalizers: { normalizeUrl, normalizeCompanyTitle },
  });

  const existingUrls: string[] = [];
  const existingCompanyTitles: string[] = [];

  if (batchUrls.size > 0 || batchCompanyTitles.size > 0) {
    const filters = [];
    if (batchUrls.size > 0) {
      filters.push(inArray(vacancies.normalizedUrl, Array.from(batchUrls)));
    }
    if (batchCompanyTitles.size > 0) {
      filters.push(
        inArray(vacancies.normalizedCompanyTitle, Array.from(batchCompanyTitles))
      );
    }

    const matchingExisting = await db
      .select({
        normalizedUrl: vacancies.normalizedUrl,
        normalizedCompanyTitle: vacancies.normalizedCompanyTitle,
      })
      .from(vacancies)
      .where(and(eq(vacancies.userId, user.id), or(...filters)));

    for (const r of matchingExisting) {
      existingUrls.push(r.normalizedUrl);
      existingCompanyTitles.push(r.normalizedCompanyTitle);
    }
  }

  const { itemsToInsert } = deduplicateIngestCandidates({
    candidates,
    dateStr,
    existingUrls,
    existingCompanyTitles,
  });

  const toInsertVacancies: Array<typeof vacancies.$inferInsert> = itemsToInsert.map(
    (item) => ({
      userId: user.id,
      candidateSlug: user.slug,
      ...item,
    })
  );

  let insertedVacancies = 0;
  let insertedTopVacancies: Array<{ company: string; title: string }> = [];
  if (toInsertVacancies.length > 0) {
    const inserted = await db
      .insert(vacancies)
      .values(toInsertVacancies)
      .onConflictDoNothing({ target: [vacancies.userId, vacancies.normalizedUrl] })
      .returning({
        id: vacancies.id,
        tier: vacancies.tier,
        company: vacancies.company,
        title: vacancies.title,
      });
    insertedVacancies = inserted.length;
    insertedTopVacancies = inserted
      .filter((r) => r.tier === VacancyTier.Top)
      .map((r) => ({ company: r.company, title: r.title }));
  }

  const toInsertExplored: Array<typeof exploredVacancies.$inferInsert> = [];
  const seenExploredUrls = new Set<string>();
  for (const item of explored) {
    const rawUrl = String(item.url || '').trim();
    const company = String(item.company || '').trim();
    const title = String(item.title || '').trim();
    const normUrl =
      normalizeUrl(rawUrl) ||
      `no-url:${normalizeCompanyTitle(company, title)}:${dateStr}`;
    if (!normUrl || seenExploredUrls.has(normUrl)) continue;
    seenExploredUrls.add(normUrl);

    toInsertExplored.push({
      userId: user.id,
      candidateSlug: user.slug,
      batchDate: dateStr,
      type: String(item.type || 'Explorada').trim(),
      company,
      title,
      city: String(item.city || '').trim(),
      salary: String(item.salary || '').trim(),
      platform: String(item.platform || '').trim(),
      url: rawUrl || normUrl,
      normalizedUrl: normUrl,
      notes: String(item.notes || '').trim(),
    });
  }

  let insertedExplored = 0;
  if (toInsertExplored.length > 0) {
    const inserted = await db
      .insert(exploredVacancies)
      .values(toInsertExplored)
      .onConflictDoNothing({
        target: [exploredVacancies.userId, exploredVacancies.normalizedUrl],
      })
      .returning({ id: exploredVacancies.id });
    insertedExplored = inserted.length;
  }

  const portalsCheckedCount = countActiveSearchAuditPortals(searchAudit);

  const [runRow] = await db
    .insert(searchRuns)
    .values({
      userId: user.id,
      candidateSlug: user.slug,
      runDate: dateStr,
      topCount: top3.length,
      alternativesCount: alternatives.length,
      exploredCount: explored.length,
      portalsCheckedCount: portalsCheckedCount || searchAudit.length,
      searchAudit,
      roadmap,
    })
    .onConflictDoUpdate({
      target: [searchRuns.userId, searchRuns.runDate],
      set: {
        topCount: top3.length,
        alternativesCount: alternatives.length,
        exploredCount: explored.length,
        portalsCheckedCount: portalsCheckedCount || searchAudit.length,
        searchAudit,
        roadmap,
      },
    })
    .returning({ id: searchRuns.id });

  let pushResult = {
    configured: false,
    skipped: true,
    activeSubscriptions: 0,
    sent: 0,
    failed: 0,
  };
  if (insertedTopVacancies.length > 0) {
    try {
      pushResult = await sendNewVacanciesPush({
        userId: user.id,
        shortName: user.shortName,
        dateStr,
        insertedTopVacancies,
      });
    } catch (err) {
      console.error('[ingest] Error enviando push de nuevas vacantes:', err);
    }
  }

  return NextResponse.json({
    ok: true,
    candidate: user.slug,
    dateStr,
    insertedVacancies,
    skippedDuplicates: top3.length + alternatives.length - insertedVacancies,
    insertedExplored,
    searchRunId: runRow?.id ?? null,
    push: pushResult,
  });
}
