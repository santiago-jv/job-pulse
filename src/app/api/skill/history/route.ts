import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { exploredVacancies, getDb, users, vacancies } from '@/db';
import { AppliedFlag, VacancyTier, isPendingStatus } from '@/domain/enums';
import { requireSkillApiKey } from '@/lib/http';
import { normalizeCompanyTitle, normalizeUrl } from '@/lib/normalize';

export async function GET(req: NextRequest) {
  const apiKeyError = requireSkillApiKey(req);
  if (apiKeyError) return apiKeyError;

  const candidateSlug = req.nextUrl.searchParams.get('candidate')?.trim().toLowerCase();
  if (!candidateSlug) {
    return NextResponse.json({ error: 'Parámetro candidate requerido' }, { status: 400 });
  }

  const db = getDb();
  const [user] = await db
    .select({ id: users.id, slug: users.slug })
    .from(users)
    .where(eq(users.slug, candidateSlug))
    .limit(1);

  if (!user) {
    return NextResponse.json({ error: `Candidato '${candidateSlug}' no encontrado` }, { status: 404 });
  }

  const [sent, explored] = await Promise.all([
    db
      .select({
        id: vacancies.id,
        legacyRowNumber: vacancies.legacyRowNumber,
        batchDate: vacancies.batchDate,
        tier: vacancies.tier,
        company: vacancies.company,
        title: vacancies.title,
        city: vacancies.city,
        salary: vacancies.salary,
        platform: vacancies.platform,
        datePosted: vacancies.datePosted,
        url: vacancies.url,
        quickPitch: vacancies.quickPitch,
        normalizedUrl: vacancies.normalizedUrl,
        normalizedCompanyTitle: vacancies.normalizedCompanyTitle,
        status: vacancies.status,
        applied: vacancies.applied,
        appliedDate: vacancies.appliedDate,
        feedback: vacancies.feedback,
        processStatus: vacancies.processStatus,
        autoMarkedApplied: vacancies.autoMarkedApplied,
        clickCount: vacancies.clickCount,
      })
      .from(vacancies)
      .where(eq(vacancies.userId, user.id))
      .orderBy(desc(vacancies.batchDate), desc(vacancies.id)),
    db
      .select({
        id: exploredVacancies.id,
        batchDate: exploredVacancies.batchDate,
        type: exploredVacancies.type,
        company: exploredVacancies.company,
        title: exploredVacancies.title,
        city: exploredVacancies.city,
        salary: exploredVacancies.salary,
        platform: exploredVacancies.platform,
        url: exploredVacancies.url,
        normalizedUrl: exploredVacancies.normalizedUrl,
        notes: exploredVacancies.notes,
      })
      .from(exploredVacancies)
      .where(eq(exploredVacancies.userId, user.id))
      .orderBy(desc(exploredVacancies.batchDate), desc(exploredVacancies.id)),
  ]);

  const topSent = sent.filter((v) => v.tier === VacancyTier.Top);
  const altSent = sent.filter((v) => v.tier === VacancyTier.Alternative);

  const sentUrls = Array.from(
    new Set(topSent.map((v) => v.normalizedUrl || normalizeUrl(v.url)).filter(Boolean))
  );

  const sentCompanyTitles = Array.from(
    new Set(
      topSent
        .map((v) => v.normalizedCompanyTitle || normalizeCompanyTitle(v.company, v.title))
        .filter(Boolean)
    )
  );

  const exploredUrls = Array.from(
    new Set([
      ...explored.map((e) => e.normalizedUrl || normalizeUrl(e.url)),
      ...altSent.map((v) => v.normalizedUrl || normalizeUrl(v.url)),
    ].filter(Boolean))
  );

  const sentRows = topSent.map((v, idx) => ({
    rowNumber: v.legacyRowNumber ?? v.id ?? idx + 2,
    id: v.id,
    date: v.batchDate,
    tier: v.tier,
    company: v.company,
    title: v.title,
    city: v.city,
    salary: v.salary,
    platform: v.platform,
    datePosted: v.datePosted,
    url: v.url,
    status: v.status,
    applied: v.applied,
    appliedDate: v.appliedDate,
    feedback: v.feedback,
    processStatus: v.processStatus,
    autoMarkedApplied: v.autoMarkedApplied,
    clickCount: v.clickCount,
  }));

  const feedbackEntries = sentRows.filter(
    (r) =>
      r.feedback ||
      !isPendingStatus(r.status) ||
      r.applied === AppliedFlag.Yes
  );

  const exploredRows = [
    ...altSent.map((v, idx) => ({
      rowNumber: v.legacyRowNumber ?? v.id ?? idx + 2,
      date: v.batchDate,
      type: 'Alternativa',
      company: v.company,
      title: v.title,
      city: v.city,
      salary: v.salary,
      platform: v.platform,
      url: v.url,
      notes: v.quickPitch || '',
    })),
    ...explored.map((e, idx) => ({
      rowNumber: e.id ?? idx + 2,
      date: e.batchDate,
      type: e.type,
      company: e.company,
      title: e.title,
      city: e.city,
      salary: e.salary,
      platform: e.platform,
      url: e.url,
      notes: e.notes,
    })),
  ];

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, '');

  return NextResponse.json({
    configured: true,
    source: 'jobpulse-db',
    candidate: user.slug,
    appUrl,
    sheetUrl: appUrl,
    hasWriteWebhook: true,
    totalSentVacancies: sentRows.length,
    totalExploredVacancies: exploredRows.length,
    sentUrls,
    sentCompanyTitles,
    exploredUrls,
    feedbackEntries,
    sentRows,
    sentVacancies: sentRows,
    exploredRows,
  });
}
