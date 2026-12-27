import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb, searchRuns, users } from '@/db';
import { VacancyFilter, VacancyTierFilter } from '@/domain/enums';
import { sanitizeUser } from '@/lib/auth';
import { jsonWithRefreshedSession, requireAdminUser } from '@/lib/http';
import { getCandidateMetricsSql, queryUserVacanciesPage } from '@/lib/queries';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { auth, errorResponse } = await requireAdminUser();
  if (errorResponse) return errorResponse;

  const { slug } = await context.params;
  const db = getDb();
  const [candidate] = await db
    .select()
    .from(users)
    .where(eq(users.slug, slug))
    .limit(1);

  if (!candidate) {
    return NextResponse.json({ error: 'Candidato no encontrado' }, { status: 404 });
  }

  const sp = req.nextUrl.searchParams;
  const limit = Number(sp.get('limit')) || 25;
  const cursor = sp.get('cursor');
  const status = sp.get('status') || VacancyFilter.All;
  const tier = sp.get('tier') || VacancyTierFilter.All;
  const q = sp.get('q') || '';
  const includeMeta = sp.get('includeMeta') !== '0';

  const [page, metrics, runs] = await Promise.all([
    queryUserVacanciesPage({
      userId: candidate.id,
      limit,
      cursor,
      status,
      tier,
      q,
    }),
    getCandidateMetricsSql(candidate),
    includeMeta
      ? db
          .select()
          .from(searchRuns)
          .where(eq(searchRuns.userId, candidate.id))
          .orderBy(desc(searchRuns.runDate))
          .limit(5)
      : Promise.resolve(null),
  ]);

  return jsonWithRefreshedSession(
    {
      candidate: sanitizeUser(candidate),
      metrics,
      vacancies: page.items,
      nextCursor: page.nextCursor,
      hasMore: page.hasMore,
      filteredTotal: page.filteredTotal,
      ...(includeMeta ? { runs: runs ?? [] } : {}),
    },
    auth.refreshedTokens
  );
}
