import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, users, vacancies } from '@/db';
import {
  VacancyTier,
  computeVacancyClickTransition,
  isAdminRole,
} from '@/domain';
import {
  canAccessUserResource,
  jsonWithRefreshedSession,
  parsePositiveIntId,
  requireAuthenticatedUser,
} from '@/lib/http';
import { getColombiaDateStr } from '@/lib/normalize';
import { getCandidateMetricsSql } from '@/lib/queries';

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { auth, errorResponse } = await requireAuthenticatedUser();
  if (errorResponse) return errorResponse;

  const { id } = await context.params;
  const vacancyId = parsePositiveIntId(id);
  if (!vacancyId) {
    return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
  }

  const db = getDb();
  const [existing] = await db
    .select()
    .from(vacancies)
    .where(eq(vacancies.id, vacancyId))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: 'Vacante no encontrada' }, { status: 404 });
  }

  if (!canAccessUserResource(auth.user, existing.userId)) {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 });
  }

  if (!isAdminRole(auth.user.role) && existing.tier !== VacancyTier.Top) {
    return NextResponse.json({ error: 'Vacante no encontrada' }, { status: 404 });
  }

  const now = new Date();
  const transition = computeVacancyClickTransition(
    existing,
    now,
    getColombiaDateStr(now)
  );

  const [updated] = await db
    .update(vacancies)
    .set(transition.patch)
    .where(eq(vacancies.id, vacancyId))
    .returning();

  const targetUser =
    existing.userId === auth.user.id
      ? auth.user
      : (await db.select().from(users).where(eq(users.id, existing.userId)).limit(1))[0];
  const metrics = targetUser ? await getCandidateMetricsSql(targetUser) : null;

  return jsonWithRefreshedSession(
    {
      ok: true,
      autoMarkedNow: transition.shouldAutoMark,
      vacancy: updated,
      metrics: metrics
        ? {
            totalSent: metrics.totalSent,
            pendiente: metrics.pendienteRaw,
            applied: metrics.applied,
            entrevista: metrics.entrevista,
            noAplico: metrics.noAplico,
            other: metrics.other,
            adoptionRate: metrics.adoptionRate,
          }
        : undefined,
    },
    auth.refreshedTokens
  );
}
