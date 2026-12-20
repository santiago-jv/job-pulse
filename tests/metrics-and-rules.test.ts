import { describe, expect, it } from 'vitest';
import {
  AppliedFlag,
  VacancyStatus,
  computeAdoptionRate,
  computeCandidateScore,
  computeVacancyClickTransition,
  computeVacancyPatchTransition,
} from '@/domain';
import { computeCandidateMetrics, daysSinceDate } from '@/lib/metrics';
import type { Vacancy } from '@/db/schema';

function makeVacancy(overrides: Partial<Vacancy>): Vacancy {
  const now = new Date('2026-12-20T12:00:00Z');
  return {
    id: 1,
    userId: 1,
    candidateSlug: 'ortiz',
    tier: 'top',
    batchDate: '2026-12-19',
    company: 'Acme',
    title: 'Soporte TI',
    city: 'Santa Marta',
    salary: 'A convenir',
    platform: 'Computrabajo',
    datePosted: '2026-12-19',
    url: 'https://example.com/1',
    normalizedUrl: 'https://example.com/1',
    normalizedCompanyTitle: 'acme|||soporte ti',
    sourceUrl: '',
    quickPitch: '',
    status: VacancyStatus.Pendiente,
    applied: AppliedFlag.No,
    appliedDate: '',
    feedback: '',
    processStatus: VacancyStatus.Pendiente,
    autoMarkedApplied: false,
    clickedAt: null,
    clickCount: 0,
    legacyRowNumber: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('scoring formulas', () => {
  it('computes adoption rate and handles empty lists', () => {
    expect(computeAdoptionRate(0, 0, 0)).toBe(0);
    expect(computeAdoptionRate(3, 1, 8)).toBe(50);
  });

  it('computes weighted ranking score', () => {
    expect(
      computeCandidateScore({
        applied: 4,
        entrevista: 2,
        ofertas: 1,
        withFeedback: 3,
        descartadoInaccion: 5,
      })
    ).toBe(4 * 3 + 2 * 5 + 1 * 8 + 3 * 2 - 5);
  });
});

describe('computeCandidateMetrics', () => {
  it('archives stale pending vacancies (>14d) as Descartado por inacción', () => {
    const user = {
      slug: 'ortiz',
      fullName: 'Andrés Ortiz',
      shortName: 'Andrés',
      email: 'ortiz@example.com',
      profileTitle: 'Soporte TI',
      role: 'candidate',
      passwordHash: 'hash',
      lastSeenAt: null,
    };

    const oldDate = '2020-01-01';
    expect(daysSinceDate(oldDate, new Date('2020-01-20T12:00:00Z'))).toBe(19);

    const metrics = computeCandidateMetrics(user, [
      makeVacancy({ id: 1, batchDate: oldDate, status: VacancyStatus.Pendiente }),
      makeVacancy({
        id: 2,
        batchDate: new Date().toISOString().slice(0, 10),
        status: VacancyStatus.Entrevista,
        feedback: 'Llamada agendada',
      }),
      makeVacancy({
        id: 3,
        batchDate: new Date().toISOString().slice(0, 10),
        status: VacancyStatus.OfertaContratado,
        autoMarkedApplied: true,
        clickCount: 2,
      }),
      makeVacancy({
        id: 4,
        batchDate: new Date().toISOString().slice(0, 10),
        status: VacancyStatus.NoAplico,
      }),
    ]);

    expect(metrics.totalSent).toBe(4);
    expect(metrics.descartadoInaccion).toBe(1);
    expect(metrics.applied).toBe(2);
    expect(metrics.entrevista).toBe(1);
    expect(metrics.ofertas).toBe(1);
    expect(metrics.noAplico).toBe(1);
    expect(metrics.withFeedback).toBe(1);
    expect(metrics.autoMarkedCount).toBe(1);
    expect(metrics.clickThroughCount).toBe(1);
    expect(metrics.adoptionRate).toBe(75);
    expect(metrics.activated).toBe(true);
  });
});

describe('vacancy state transitions', () => {
  it('auto-populates appliedDate when switching to an applied status', () => {
    const next = computeVacancyPatchTransition(
      makeVacancy({}),
      { status: VacancyStatus.ProcesoIniciado, feedback: 'Enviada CV' },
      '2026-12-20'
    );
    expect(next.status).toBe(VacancyStatus.ProcesoIniciado);
    expect(next.applied).toBe(AppliedFlag.Yes);
    expect(next.appliedDate).toBe('2026-12-20');
    expect(next.feedback).toBe('Enviada CV');
  });

  it('clears autoMarkedApplied and appliedDate on undo to Pendiente', () => {
    const next = computeVacancyPatchTransition(
      makeVacancy({
        status: VacancyStatus.ProcesoIniciado,
        applied: AppliedFlag.Yes,
        appliedDate: '2026-12-19',
        autoMarkedApplied: true,
      }),
      { status: VacancyStatus.Pendiente, undoAutoApply: true },
      '2026-12-20'
    );
    expect(next.status).toBe(VacancyStatus.Pendiente);
    expect(next.applied).toBe(AppliedFlag.No);
    expect(next.appliedDate).toBe('');
    expect(next.autoMarkedApplied).toBe(false);
  });

  it('auto-marks pending vacancy on click and leaves applied ones untouched', () => {
    const now = new Date('2026-12-20T15:00:00Z');
    const pendingRes = computeVacancyClickTransition(makeVacancy({}), now, '2026-12-20');
    expect(pendingRes.shouldAutoMark).toBe(true);
    expect(pendingRes.nextClickCount).toBe(1);
    expect(pendingRes.patch.status).toBe(VacancyStatus.ProcesoIniciado);
    expect(pendingRes.patch.applied).toBe(AppliedFlag.Yes);
    expect(pendingRes.patch.autoMarkedApplied).toBe(true);

    const appliedRes = computeVacancyClickTransition(
      makeVacancy({ status: VacancyStatus.Entrevista, applied: AppliedFlag.Yes, clickCount: 3 }),
      now,
      '2026-12-20'
    );
    expect(appliedRes.shouldAutoMark).toBe(false);
    expect(appliedRes.nextClickCount).toBe(4);
    expect(appliedRes.patch.status).toBeUndefined();
  });
});
