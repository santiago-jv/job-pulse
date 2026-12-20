import { desc } from 'drizzle-orm';
import { getDb, searchRuns } from '@/db';
import { jsonWithRefreshedSession, requireAdminUser } from '@/lib/http';
import {
  computeAdminOverviewTotals,
  getAllCandidatesMetricsSql,
} from '@/lib/queries';

export async function GET() {
  const { auth, errorResponse } = await requireAdminUser();
  if (errorResponse) return errorResponse;

  const db = getDb();
  const [candidatesMetrics, recentRuns] = await Promise.all([
    getAllCandidatesMetricsSql(),
    db
      .select({
        candidateSlug: searchRuns.candidateSlug,
        runDate: searchRuns.runDate,
        portalsCheckedCount: searchRuns.portalsCheckedCount,
      })
      .from(searchRuns)
      .orderBy(desc(searchRuns.runDate))
      .limit(20),
  ]);

  const latestRunBySlug = new Map<string, (typeof recentRuns)[number]>();
  for (const r of recentRuns) {
    if (!latestRunBySlug.has(r.candidateSlug)) {
      latestRunBySlug.set(r.candidateSlug, r);
    }
  }

  const candidates = candidatesMetrics.map((c) => ({
    ...c,
    latestRun: latestRunBySlug.get(c.slug) ?? null,
  }));

  const totals = computeAdminOverviewTotals(candidates);

  return jsonWithRefreshedSession({ totals, candidates }, auth.refreshedTokens);
}
