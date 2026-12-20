import {
  AppliedFlag,
  VacancyStatus,
  isPendingStatus,
  type AppliedFlagValue,
} from './enums';

export interface VacancyStateSnapshot {
  status: string;
  applied: string;
  appliedDate: string;
  feedback: string;
  processStatus: string;
  autoMarkedApplied: boolean;
  clickCount: number;
}

export interface VacancyPatchInput {
  status?: string;
  feedback?: string;
  appliedDate?: string;
  processStatus?: string;
  undoAutoApply?: boolean;
}

export interface VacancyPatchTransition {
  status: string;
  applied: AppliedFlagValue;
  appliedDate: string;
  feedback: string;
  processStatus: string;
  autoMarkedApplied: boolean;
}

export interface VacancyClickTransition {
  shouldAutoMark: boolean;
  nextClickCount: number;
  patch: {
    clickedAt: Date;
    clickCount: number;
    updatedAt: Date;
    status?: string;
    applied?: AppliedFlagValue;
    appliedDate?: string;
    processStatus?: string;
    autoMarkedApplied?: boolean;
  };
}

export function isAppliedVacancyStatus(
  status?: string | null,
  applied?: string | null
): boolean {
  const s = String(status || '').toLowerCase().trim();
  const a = String(applied || '').toLowerCase().trim();
  if (
    s.includes('no aplic') ||
    s.includes('descartad') ||
    s.includes('cerrada') ||
    s.includes('expirada')
  ) {
    return false;
  }
  if (
    s.includes('proceso') ||
    s.includes('aplic') ||
    s.includes('postulad') ||
    s.includes('entrevista') ||
    s.includes('oferta') ||
    s.includes('contratad')
  ) {
    return true;
  }
  return a === 'sí' || a === 'si' || a === 'yes' || a === 'true';
}

export function mapStatusToAppliedFlagValue(status: string): AppliedFlagValue {
  return isAppliedVacancyStatus(status, '') ? AppliedFlag.Yes : AppliedFlag.No;
}

function shouldClearAutoApply(
  patch: VacancyPatchInput,
  nextStatus: string
): boolean {
  return Boolean(
    patch.undoAutoApply ||
      nextStatus === VacancyStatus.Pendiente ||
      nextStatus === VacancyStatus.NoAplico
  );
}

export function computeVacancyPatchTransition(
  existing: VacancyStateSnapshot,
  patch: VacancyPatchInput,
  todayIso: string
): VacancyPatchTransition {
  const nextStatus =
    patch.status !== undefined
      ? String(patch.status).trim() || VacancyStatus.Pendiente
      : existing.status || VacancyStatus.Pendiente;

  const nextApplied = mapStatusToAppliedFlagValue(nextStatus);
  let nextAppliedDate =
    patch.appliedDate !== undefined
      ? String(patch.appliedDate).trim()
      : existing.appliedDate;

  if (nextApplied === AppliedFlag.Yes && !nextAppliedDate) {
    nextAppliedDate = todayIso;
  }
  if (nextApplied === AppliedFlag.No && shouldClearAutoApply(patch, nextStatus)) {
    nextAppliedDate = '';
  }

  const nextProcessStatus =
    patch.processStatus !== undefined
      ? String(patch.processStatus).trim() || nextStatus
      : nextStatus;

  const nextAutoMarked = shouldClearAutoApply(patch, nextStatus)
    ? false
    : existing.autoMarkedApplied;

  return {
    status: nextStatus,
    applied: nextApplied,
    appliedDate: nextAppliedDate,
    feedback:
      patch.feedback !== undefined
        ? String(patch.feedback).trim()
        : existing.feedback,
    processStatus: nextProcessStatus,
    autoMarkedApplied: nextAutoMarked,
  };
}

export function computeVacancyClickTransition(
  existing: VacancyStateSnapshot,
  now: Date,
  todayIso: string
): VacancyClickTransition {
  const alreadyApplied = isAppliedVacancyStatus(existing.status, existing.applied);
  const shouldAutoMark = !alreadyApplied && isPendingStatus(existing.status);
  const nextClickCount = existing.clickCount + 1;

  const patch: VacancyClickTransition['patch'] = {
    clickedAt: now,
    clickCount: nextClickCount,
    updatedAt: now,
  };

  if (shouldAutoMark) {
    patch.status = VacancyStatus.ProcesoIniciado;
    patch.applied = AppliedFlag.Yes;
    patch.appliedDate = existing.appliedDate || todayIso;
    patch.processStatus = VacancyStatus.ProcesoIniciado;
    patch.autoMarkedApplied = true;
  }

  return {
    shouldAutoMark,
    nextClickCount,
    patch,
  };
}
