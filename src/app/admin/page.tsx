import { redirect } from 'next/navigation';
import { isAdminRole } from '@/domain/enums';
import { authenticateFromCookies } from '@/lib/auth';
import {
  computeAdminOverviewTotals,
  getAllCandidatesMetricsSql,
} from '@/lib/queries';
import { AdminDashboard } from '@/components/AdminDashboard';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const auth = await authenticateFromCookies();
  if (!auth) {
    redirect('/login');
  }
  if (!isAdminRole(auth.user.role)) {
    redirect('/');
  }

  const candidates = await getAllCandidatesMetricsSql();
  const totals = computeAdminOverviewTotals(candidates);

  return <AdminDashboard initialTotals={totals} initialCandidates={candidates} />;
}
