import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { and, eq } from 'drizzle-orm';
import { getDb, searchRuns, users, vacancies, exploredVacancies } from '../src/db';
import { AppliedFlag, VacancyTier, type VacancyTierValue } from '../src/domain/enums';
import { isAppliedStatus, normalizeDateToIso, normalizeUrl } from '../src/lib/normalize';

const SKILLS_ROOT = path.join(os.homedir(), '.gemini/antigravity/skills');

const SLUGS = ['sebastian', 'jhoiner', 'zulay', 'lady', 'luciana', 'kevin', 'santiago'];

async function main() {
  const db = getDb();

  // 1. Normalize all vacancies batchDate + applied flag
  const allVac = await db.select().from(vacancies);
  let fixedDates = 0;
  let fixedApplied = 0;

  for (const v of allVac) {
    const iso = normalizeDateToIso(v.batchDate);
    const shouldBeApplied = isAppliedStatus(v.status, v.applied) ? AppliedFlag.Yes : AppliedFlag.No;
    if (iso !== v.batchDate || shouldBeApplied !== v.applied) {
      await db
        .update(vacancies)
        .set({
          batchDate: iso,
          applied: shouldBeApplied,
        })
        .where(eq(vacancies.id, v.id));
      if (iso !== v.batchDate) fixedDates++;
      if (shouldBeApplied !== v.applied) fixedApplied++;
    }
  }

  // 2. Normalize all explored_vacancies batchDate
  const allExp = await db.select().from(exploredVacancies);
  let fixedExpDates = 0;
  for (const e of allExp) {
    const iso = normalizeDateToIso(e.batchDate);
    if (iso !== e.batchDate) {
      await db
        .update(exploredVacancies)
        .set({ batchDate: iso })
        .where(eq(exploredVacancies.id, e.id));
      fixedExpDates++;
    }
  }

  // 3. Backfill search_runs & platform/quickPitch from scripts/reporte_2026-12-12.json
  let backfilledRuns = 0;
  let enrichedVacancies = 0;

  for (const slug of SLUGS) {
    const [user] = await db.select().from(users).where(eq(users.slug, slug)).limit(1);
    if (!user) continue;

    const reportPath = path.join(
      SKILLS_ROOT,
      `busqueda-empleo-${slug}`,
      'scripts',
      'reporte_2026-12-12.json'
    );
    if (!fs.existsSync(reportPath)) continue;

    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8')) as Record<string, unknown>;
    const topList = Array.isArray(report.top3)
      ? (report.top3 as Array<Record<string, unknown>>)
      : Array.isArray(report.vacancies)
      ? (report.vacancies as Array<Record<string, unknown>>)
      : [];
    const altList = Array.isArray(report.alternatives)
      ? (report.alternatives as Array<Record<string, unknown>>)
      : [];
    const expList = Array.isArray(report.explored) ? report.explored : [];
    const searchAudit = Array.isArray(report.searchAudit) ? report.searchAudit : [];
    const roadmap =
      report.roadmap && typeof report.roadmap === 'object'
        ? (report.roadmap as Record<string, unknown>)
        : {};

    await db
      .insert(searchRuns)
      .values({
        userId: user.id,
        candidateSlug: user.slug,
        runDate: '2026-12-12',
        topCount: topList.length,
        alternativesCount: altList.length,
        exploredCount: expList.length,
        portalsCheckedCount: searchAudit.length,
        searchAudit,
        roadmap,
      })
      .onConflictDoUpdate({
        target: [searchRuns.userId, searchRuns.runDate],
        set: {
          topCount: topList.length,
          alternativesCount: altList.length,
          exploredCount: expList.length,
          portalsCheckedCount: searchAudit.length,
          searchAudit,
          roadmap,
        },
      });
    backfilledRuns++;

    const userVacs = await db
      .select()
      .from(vacancies)
      .where(and(eq(vacancies.userId, user.id), eq(vacancies.batchDate, '2026-12-12')));

    const enrichMap = new Map<
      string,
      { tier: VacancyTierValue; platform: string; datePosted: string; quickPitch: string }
    >();
    for (const item of topList) {
      const nu = normalizeUrl(String(item.url || ''));
      if (nu) {
        enrichMap.set(nu, {
          tier: VacancyTier.Top,
          platform: String(item.platform || ''),
          datePosted: String(item.datePosted || ''),
          quickPitch: String(item.quickPitch || ''),
        });
      }
    }
    for (const item of altList) {
      const nu = normalizeUrl(String(item.url || ''));
      if (nu && !enrichMap.has(nu)) {
        enrichMap.set(nu, {
          tier: VacancyTier.Alternative,
          platform: String(item.platform || ''),
          datePosted: String(item.datePosted || ''),
          quickPitch: '',
        });
      }
    }

    for (const uv of userVacs) {
      const e = enrichMap.get(uv.normalizedUrl);
      if (!e) continue;
      if (!uv.platform || !uv.datePosted || (!uv.quickPitch && e.quickPitch)) {
        await db
          .update(vacancies)
          .set({
            tier: e.tier || uv.tier,
            platform: uv.platform || e.platform,
            datePosted: uv.datePosted || e.datePosted,
            quickPitch: uv.quickPitch || e.quickPitch,
          })
          .where(eq(vacancies.id, uv.id));
        enrichedVacancies++;
      }
    }
  }

  console.log({
    fixedDates,
    fixedApplied,
    fixedExpDates,
    backfilledRuns,
    enrichedVacancies,
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
