import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { eq } from 'drizzle-orm';
import {
  AppliedFlag,
  UserRole,
  VacancyStatus,
  VacancyTier,
  resolvePasswordTokenPurpose,
  type VacancyTierValue,
} from '../src/domain/enums';
import {
  exploredVacancies,
  getDb,
  passwordTokens,
  searchRuns,
  users,
  vacancies,
} from '../src/db';
import { generateOpaqueToken, sha256Hex } from '../src/lib/auth';
import {
  isAppliedStatus,
  normalizeCompanyTitle,
  normalizeDateToIso,
  normalizeUrl,
} from '../src/lib/normalize';

const SKILLS_ROOT = path.join(os.homedir(), '.gemini/antigravity/skills');
const SCRATCH_LINKS_PATH = path.join(
  os.homedir(),
  '.gemini/antigravity/brain/9bebc0f9-376f-41cf-bd0a-83e53895443a/scratch/activation_links.json'
);

const CANDIDATE_SEED = [
  {
    slug: 'sebastian',
    skillDir: 'busqueda-empleo-sebastian',
    fullName: 'Sebastián Olayo Villamil',
    shortName: 'Sebastián',
    email: 'olayosebastian61@gmail.com',
    profileTitle: 'Soporte TI Junior & Redes',
    role: UserRole.Candidate,
  },
  {
    slug: 'jhoiner',
    skillDir: 'busqueda-empleo-jhoiner',
    fullName: 'Jhoiner David De La Cruz Correa',
    shortName: 'Jhoiner',
    email: 'jhoinerc4@gmail.com',
    profileTitle: 'Empleo Digno & Operativo (Urgente)',
    role: UserRole.Candidate,
  },
  {
    slug: 'zulay',
    skillDir: 'busqueda-empleo-zulay',
    fullName: 'Zulay Dayana Ardila Montalbán',
    shortName: 'Zulay',
    email: 'zudaari03@gmail.com',
    profileTitle: 'Auxiliar Jurídico & Legal',
    role: UserRole.Candidate,
  },
  {
    slug: 'lady',
    skillDir: 'busqueda-empleo-lady',
    fullName: 'Lady Johana Suárez Rico',
    shortName: 'Lady',
    email: 'ladyjohana2030@gmail.com',
    profileTitle: 'Crédito & Finanzas Junior',
    role: UserRole.Candidate,
  },
  {
    slug: 'luciana',
    skillDir: 'busqueda-empleo-luciana',
    fullName: 'Luciana Moreno Ospino',
    shortName: 'Luciana',
    email: 'isluci1111@gmail.com',
    profileTitle: 'Ventas, Locales & Atención al Cliente',
    role: UserRole.Candidate,
  },
  {
    slug: 'kevin',
    skillDir: 'busqueda-empleo-kevin',
    fullName: 'Kevin Albadalejo Castillo',
    shortName: 'Kevin',
    email: 'kevinalbadalejocastillo@gmail.com',
    profileTitle: 'Empleo Digno Santa Marta',
    role: UserRole.Candidate,
  },
  {
    slug: 'santiago',
    skillDir: 'busqueda-empleo-santiago',
    fullName: 'Santiago Olayo Villamil',
    shortName: 'Santiago',
    email: 'santiagojv.work@gmail.com',
    profileTitle: 'Semi-Senior / Senior Full Stack & Backend',
    role: UserRole.Admin,
  },
];

function extractJsonFromStdout(raw: string): Record<string, unknown> {
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1) {
    throw new Error('No JSON object found in sync_sheets stdout');
  }
  return JSON.parse(raw.slice(firstBrace, lastBrace + 1));
}

async function main() {
  const db = getDb();
  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL || 'https://jobpulse.vercel.app'
  ).replace(/\/+$/, '');

  const activationRecords: Array<{
    slug: string;
    shortName: string;
    fullName: string;
    email: string;
    activationUrl: string;
  }> = [];

  for (const seed of CANDIDATE_SEED) {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.slug, seed.slug))
      .limit(1);

    let user = existing[0];
    if (!user) {
      const [inserted] = await db
        .insert(users)
        .values({
          slug: seed.slug,
          fullName: seed.fullName,
          shortName: seed.shortName,
          email: seed.email.toLowerCase(),
          profileTitle: seed.profileTitle,
          role: seed.role,
          isActive: true,
        })
        .returning();
      user = inserted;
    } else {
      const [updated] = await db
        .update(users)
        .set({
          fullName: seed.fullName,
          shortName: seed.shortName,
          email: seed.email.toLowerCase(),
          profileTitle: seed.profileTitle,
          role: seed.role,
          isActive: true,
        })
        .where(eq(users.id, user.id))
        .returning();
      user = updated;
    }

    // 1. Read live from Google Sheet
    const syncScript = path.join(SKILLS_ROOT, seed.skillDir, 'scripts/sync_sheets.mjs');
    const rawOut = execFileSync('node', [syncScript, '--action', 'read'], {
      encoding: 'utf8',
      maxBuffer: 15 * 1024 * 1024,
    });
    const sheetData = extractJsonFromStdout(rawOut);
    const sentRows = Array.isArray(sheetData.sentRows) ? sheetData.sentRows : [];
    const exploredRows = Array.isArray(sheetData.exploredRows)
      ? sheetData.exploredRows
      : [];

    // 2. Read local 2026-12-12 report if available for enrichment (platform, datePosted, tier, searchAudit, roadmap)
    const dec12Path = path.join(SKILLS_ROOT, seed.skillDir, 'scripts', 'reporte_2026-12-12.json');
    let dec12Report: Record<string, unknown> | null = null;
    const dec12ByNormUrl = new Map<
      string,
      { tier: string; platform?: string; datePosted?: string; quickPitch?: string }
    >();

    if (fs.existsSync(dec12Path)) {
      dec12Report = JSON.parse(fs.readFileSync(dec12Path, 'utf8'));
      const topList = Array.isArray(dec12Report?.top3) ? dec12Report.top3 : [];
      const altList = Array.isArray(dec12Report?.alternatives)
        ? dec12Report.alternatives
        : [];
      for (const item of topList as Array<Record<string, unknown>>) {
        const nu = normalizeUrl(String(item.url || ''));
        if (nu) {
          dec12ByNormUrl.set(nu, {
            tier: VacancyTier.Top,
            platform: String(item.platform || ''),
            datePosted: String(item.datePosted || ''),
            quickPitch: String(item.quickPitch || ''),
          });
        }
      }
      for (const item of altList as Array<Record<string, unknown>>) {
        const nu = normalizeUrl(String(item.url || ''));
        if (nu && !dec12ByNormUrl.has(nu)) {
          dec12ByNormUrl.set(nu, {
            tier: VacancyTier.Alternative,
            platform: String(item.platform || ''),
            datePosted: String(item.datePosted || ''),
          });
        }
      }
    }

    // 3. Upsert sentRows -> vacancies
    const seenUrls = new Set<string>();
    const vacancyInserts: Array<typeof vacancies.$inferInsert> = [];

    for (const row of sentRows as Array<Record<string, unknown>>) {
      const url = String(row.url || '').trim();
      const company = String(row.company || 'Empresa').trim();
      const title = String(row.title || 'Vacante').trim();
      const dateStr = normalizeDateToIso(String(row.date || '2026-12-01').trim());
      const normCT = normalizeCompanyTitle(company, title);
      const normUrl =
        normalizeUrl(url) || `no-url:${normCT}:${row.rowNumber || dateStr}`;

      if (seenUrls.has(normUrl)) continue;
      seenUrls.add(normUrl);

      const enrich = dec12ByNormUrl.get(normUrl);
      const rawStatus = String(row.status || VacancyStatus.Pendiente).trim() || VacancyStatus.Pendiente;
      const rawApplied = String(row.applied || '').trim();
      const appliedFlag = isAppliedStatus(rawStatus, rawApplied) ? AppliedFlag.Yes : AppliedFlag.No;

      vacancyInserts.push({
        userId: user.id,
        candidateSlug: user.slug,
        tier: (enrich?.tier as VacancyTierValue | undefined) || VacancyTier.Top,
        batchDate: dateStr,
        company,
        title,
        city: String(row.city || '').trim(),
        salary: String(row.salary || 'A convenir').trim(),
        platform: enrich?.platform || String(row.platform || '').trim(),
        datePosted: enrich?.datePosted || String(row.datePosted || '').trim(),
        url: url || normUrl,
        normalizedUrl: normUrl,
        normalizedCompanyTitle: normCT,
        sourceUrl: '',
        quickPitch: enrich?.quickPitch || '',
        status: rawStatus,
        applied: appliedFlag,
        appliedDate: String(row.appliedDate || '').trim(),
        feedback: String(row.feedback || '').trim(),
        processStatus: String(row.processStatus || rawStatus).trim(),
        autoMarkedApplied: false,
        legacyRowNumber:
          typeof row.rowNumber === 'number' ? row.rowNumber : null,
      });
    }

    // Batch insert chunks of 100
    for (let i = 0; i < vacancyInserts.length; i += 100) {
      const chunk = vacancyInserts.slice(i, i + 100);
      await db
        .insert(vacancies)
        .values(chunk)
        .onConflictDoNothing({
          target: [vacancies.userId, vacancies.normalizedUrl],
        });
    }

    // 4. Upsert exploredRows -> explored_vacancies
    const seenExplored = new Set<string>();
    const exploredInserts: Array<typeof exploredVacancies.$inferInsert> = [];
    for (const erow of exploredRows as Array<Record<string, unknown>>) {
      const url = String(erow.url || '').trim();
      const company = String(erow.company || '').trim();
      const title = String(erow.title || '').trim();
      const dateStr = String(erow.date || '2026-12-01').trim();
      const normUrl =
        normalizeUrl(url) ||
        `no-url:${normalizeCompanyTitle(company, title)}:${erow.rowNumber || dateStr}`;
      if (seenExplored.has(normUrl)) continue;
      seenExplored.add(normUrl);

      exploredInserts.push({
        userId: user.id,
        candidateSlug: user.slug,
        batchDate: dateStr,
        type: String(erow.type || 'Explorada').trim(),
        company,
        title,
        city: String(erow.city || '').trim(),
        salary: String(erow.salary || '').trim(),
        platform: String(erow.platform || '').trim(),
        url: url || normUrl,
        normalizedUrl: normUrl,
        notes: String(erow.notes || '').trim(),
      });
    }

    for (let i = 0; i < exploredInserts.length; i += 100) {
      const chunk = exploredInserts.slice(i, i + 100);
      await db
        .insert(exploredVacancies)
        .values(chunk)
        .onConflictDoNothing({
          target: [exploredVacancies.userId, exploredVacancies.normalizedUrl],
        });
    }

    // 5. Upsert 2026-12-12 search_runs metadata
    if (dec12Report) {
      const searchAudit = Array.isArray(dec12Report.searchAudit)
        ? dec12Report.searchAudit
        : [];
      const roadmap =
        dec12Report.roadmap && typeof dec12Report.roadmap === 'object'
          ? (dec12Report.roadmap as Record<string, unknown>)
          : {};
      const topCount = Array.isArray(dec12Report.top3) ? dec12Report.top3.length : 0;
      const altCount = Array.isArray(dec12Report.alternatives)
        ? dec12Report.alternatives.length
        : 0;
      const expCount = Array.isArray(dec12Report.explored)
        ? dec12Report.explored.length
        : 0;

      await db
        .insert(searchRuns)
        .values({
          userId: user.id,
          candidateSlug: user.slug,
          runDate: '2026-12-12',
          topCount,
          alternativesCount: altCount,
          exploredCount: expCount,
          portalsCheckedCount: searchAudit.length,
          searchAudit,
          roadmap,
        })
        .onConflictDoUpdate({
          target: [searchRuns.userId, searchRuns.runDate],
          set: {
            topCount,
            alternativesCount: altCount,
            exploredCount: expCount,
            portalsCheckedCount: searchAudit.length,
            searchAudit,
            roadmap,
          },
        });
    }

    // 6. Generate fresh 30-day activation token (without invalidating already activated password)
    const rawToken = generateOpaqueToken(32);
    await db.insert(passwordTokens).values({
      userId: user.id,
      tokenHash: sha256Hex(rawToken),
      purpose: resolvePasswordTokenPurpose(Boolean(user.passwordHash)),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    });

    activationRecords.push({
      slug: user.slug,
      shortName: user.shortName,
      fullName: user.fullName,
      email: user.email,
      activationUrl: `${appUrl}/activar?token=${encodeURIComponent(rawToken)}`,
    });

    // Verify DB count
    const dbSentCount = await db
      .select({ id: vacancies.id })
      .from(vacancies)
      .where(eq(vacancies.userId, user.id));
    const dbExploredCount = await db
      .select({ id: exploredVacancies.id })
      .from(exploredVacancies)
      .where(eq(exploredVacancies.userId, user.id));

    console.log(
      `MIGRATED [${seed.slug}] sheetSent=${sentRows.length} -> dbVacancies=${dbSentCount.length} | sheetExplored=${exploredRows.length} -> dbExplored=${dbExploredCount.length}`
    );
  }

  fs.mkdirSync(path.dirname(SCRATCH_LINKS_PATH), { recursive: true });
  fs.writeFileSync(
    SCRATCH_LINKS_PATH,
    JSON.stringify({ appUrl, users: activationRecords }, null, 2),
    { mode: 0o600 }
  );
  fs.chmodSync(SCRATCH_LINKS_PATH, 0o600);
  console.log('Migration complete. Activation links written with mode 600.');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
