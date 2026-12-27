import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb, searchRuns } from '@/db';
import { VacancyFilter, VacancyTierFilter, isAdminRole } from '@/domain/enums';
import { jsonWithRefreshedSession, requireAuthenticatedUser } from '@/lib/http';
import { sanitizeUser } from '@/lib/auth';
import { getCandidateMetricsSql, queryUserVacanciesPage } from '@/lib/queries';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAuthenticatedUser();
  if (errorResponse) return errorResponse;

  const sp = req.nextUrl.searchParams;
  const limit = Number(sp.get('limit')) || 20;
  const cursor = sp.get('cursor');
  const status = sp.get('status') || VacancyFilter.All;
  const tier = isAdminRole(auth.user.role)
    ? sp.get('tier') || VacancyTierFilter.All
    : VacancyTierFilter.Top;
  const q = sp.get('q') || '';
  const includeMeta = sp.get('includeMeta') !== '0';

  const db = getDb();

  const [page, metrics, latestRuns] = await Promise.all([
    queryUserVacanciesPage({
      userId: auth.user.id,
      limit,
      cursor,
      status,
      tier,
      q,
    }),
    getCandidateMetricsSql(auth.user),
    includeMeta
      ? db
          .select()
          .from(searchRuns)
          .where(eq(searchRuns.userId, auth.user.id))
          .orderBy(desc(searchRuns.runDate))
          .limit(1)
      : Promise.resolve(null),
  ]);

  return jsonWithRefreshedSession(
    {
      user: sanitizeUser(auth.user),
      metrics: {
        totalSent: metrics.totalSent,
        pendiente: metrics.pendienteRaw,
        applied: metrics.applied,
        entrevista: metrics.entrevista,
        noAplico: metrics.noAplico,
        other: metrics.other,
        adoptionRate: metrics.adoptionRate,
      },
      vacancies: page.items,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      filteredTotal: page.filteredTotal,
      ...(includeMeta ? { latestRun: latestRuns?.[0] ?? null } : {}),
    },
    auth.refreshedTokens
  );
}
