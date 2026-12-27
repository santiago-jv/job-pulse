import { redirect } from 'next/navigation';
import { desc, eq } from 'drizzle-orm';
import { getDb, searchRuns } from '@/db';
import { authenticateFromCookies, sanitizeUser } from '@/lib/auth';
import { VacancyFilter, VacancyTierFilter, parseVacancyFilter } from '@/domain/enums';
import { getCandidateMetricsSql, queryUserVacanciesPage } from '@/lib/queries';
import { VacancyDashboard } from '@/components/VacancyDashboard';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ filter?: string }>;
}) {
  const auth = await authenticateFromCookies();
  if (!auth) {
    redirect('/login');
  }

  const sp = searchParams ? await searchParams : {};
  const initialFilter = parseVacancyFilter(sp?.filter);

  const db = getDb();
  const [page, metrics, latestRuns] = await Promise.all([
    queryUserVacanciesPage({
      userId: auth.user.id,
      limit: 20,
      tier: VacancyTierFilter.Top,
      status: initialFilter === VacancyFilter.All ? undefined : initialFilter,
    }),
    getCandidateMetricsSql(auth.user),
    db
      .select()
      .from(searchRuns)
      .where(eq(searchRuns.userId, auth.user.id))
      .orderBy(desc(searchRuns.runDate))
      .limit(1),
  ]);

  const latestRun = latestRuns[0]
    ? {
        runDate: latestRuns[0].runDate,
        topCount: latestRuns[0].topCount,
        alternativesCount: latestRuns[0].alternativesCount,
        exploredCount: latestRuns[0].exploredCount,
        portalsCheckedCount: latestRuns[0].portalsCheckedCount,
        searchAudit: (latestRuns[0].searchAudit ?? []) as Array<{
          platform?: string;
          portal?: string;
          name?: string;
          status?: string;
          approvedCount?: number;
          rawFound?: number;
          foundCount?: number;
          notes?: string;
        }>,
        roadmap: (latestRuns[0].roadmap ?? {}) as Record<string, unknown>,
      }
    : null;

  return (
    <VacancyDashboard
      initialUser={sanitizeUser(auth.user)}
      initialVacancies={page.items}
      initialNextCursor={page.nextCursor}
      initialHasMore={page.hasMore}
      initialFilteredTotal={page.filteredTotal}
      initialFilter={initialFilter}
      initialMetrics={{
        totalSent: metrics.totalSent,
        pendiente: metrics.pendienteRaw,
        applied: metrics.applied,
        entrevista: metrics.entrevista,
        noAplico: metrics.noAplico,
        other: metrics.other,
        adoptionRate: metrics.adoptionRate,
      }}
      initialLatestRun={latestRun}
    />
  );
}
