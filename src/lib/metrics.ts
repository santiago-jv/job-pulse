import { DAYS_INACTIVE_ARCHIVE, isAppliedStatus } from './normalize';
import {
  VacancyStatus,
  computeAdoptionRate,
  computeCandidateScore,
  isPendingStatus,
} from '@/domain';
import type { Vacancy } from '@/db/schema';

export interface CandidateMetrics {
  slug: string;
  name: string;
  shortName: string;
  email: string;
  profileTitle: string;
  role: string;
  activated: boolean;
  lastSeenAt: string | null;
  totalSent: number;
  pendiente: number;
  applied: number;
  noAplico: number;
  entrevista: number;
  ofertas: number;
  descartadoInaccion: number;
  withFeedback: number;
  autoMarkedCount: number;
  clickThroughCount: number;
  adoptionRate: number;
  score: number;
  lastVacancyDate: string | null;
  statusBreakdown: Record<string, number>;
}

export function daysSinceDate(dateStr: string, refDate = new Date()): number {
  const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return 0;
  const dt = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00Z`);
  return Math.floor((refDate.getTime() - dt.getTime()) / (24 * 60 * 60 * 1000));
}

export function computeCandidateMetrics(
  user: {
    slug: string;
    fullName: string;
    shortName: string;
    email: string;
    profileTitle: string;
    role: string;
    passwordHash: string | null;
    lastSeenAt: Date | null;
  },
  candidateVacancies: Vacancy[]
): CandidateMetrics {
  let pendiente = 0;
  let applied = 0;
  let noAplico = 0;
  let entrevista = 0;
  let ofertas = 0;
  let descartadoInaccion = 0;
  let withFeedback = 0;
  let autoMarkedCount = 0;
  let clickThroughCount = 0;
  const statusBreakdown: Record<string, number> = {};

  let lastVacancyDate: string | null = null;

  for (const v of candidateVacancies) {
    if (!lastVacancyDate || v.batchDate > lastVacancyDate) {
      lastVacancyDate = v.batchDate;
    }
    if (v.autoMarkedApplied) autoMarkedCount++;
    if (v.clickCount > 0) clickThroughCount++;
    if (String(v.feedback || '').trim()) withFeedback++;

    let effectiveStatus = String(v.status || VacancyStatus.Pendiente).trim();

    if (
      isPendingStatus(effectiveStatus) &&
      daysSinceDate(v.batchDate) > DAYS_INACTIVE_ARCHIVE
    ) {
      effectiveStatus = VacancyStatus.DescartadoPorInaccion;
    }

    statusBreakdown[effectiveStatus] = (statusBreakdown[effectiveStatus] || 0) + 1;
    const effLower = effectiveStatus.toLowerCase();

    if (effLower.includes('inacción') || effLower.includes('inaccion')) {
      descartadoInaccion++;
    } else if (effLower.includes('entrevista')) {
      applied++;
      entrevista++;
    } else if (effLower.includes('oferta') || effLower.includes('contratad')) {
      applied++;
      ofertas++;
    } else if (isAppliedStatus(effectiveStatus, v.applied)) {
      applied++;
    } else if (effLower.includes('no aplic')) {
      noAplico++;
    } else {
      pendiente++;
    }
  }

  const totalSent = candidateVacancies.length;
  const adoptionRate = computeAdoptionRate(applied, noAplico, totalSent);
  const score = computeCandidateScore({
    applied,
    entrevista,
    ofertas,
    withFeedback,
    descartadoInaccion,
  });

  return {
    slug: user.slug,
    name: user.fullName,
    shortName: user.shortName,
    email: user.email,
    profileTitle: user.profileTitle,
    role: user.role,
    activated: Boolean(user.passwordHash),
    lastSeenAt: user.lastSeenAt ? user.lastSeenAt.toISOString() : null,
    totalSent,
    pendiente,
    applied,
    noAplico,
    entrevista,
    ofertas,
    descartadoInaccion,
    withFeedback,
    autoMarkedCount,
    clickThroughCount,
    adoptionRate,
    score,
    lastVacancyDate,
    statusBreakdown,
  };
}
