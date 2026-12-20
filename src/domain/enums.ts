/**
 * Single Source of Truth for all JobPulse domain enums and wire values.
 * Zero framework or database imports are permitted inside src/domain/.
 */

export const UserRole = {
  Candidate: 'candidate',
  Admin: 'admin',
} as const;
export type UserRoleValue = (typeof UserRole)[keyof typeof UserRole];
export const USER_ROLES = [UserRole.Candidate, UserRole.Admin] as const;

export function isAdminRole(role?: string | null): boolean {
  return role === UserRole.Admin;
}

export function parseUserRole(raw?: string | null): UserRoleValue {
  const normalized = String(raw || '').trim().toLowerCase();
  return normalized === UserRole.Admin ? UserRole.Admin : UserRole.Candidate;
}

export const PasswordTokenPurpose = {
  Activation: 'activation',
  Reset: 'reset',
} as const;
export type PasswordTokenPurposeValue =
  (typeof PasswordTokenPurpose)[keyof typeof PasswordTokenPurpose];
export const PASSWORD_TOKEN_PURPOSES = [
  PasswordTokenPurpose.Activation,
  PasswordTokenPurpose.Reset,
] as const;

export function resolvePasswordTokenPurpose(
  hasPasswordHash: boolean
): PasswordTokenPurposeValue {
  return hasPasswordHash
    ? PasswordTokenPurpose.Reset
    : PasswordTokenPurpose.Activation;
}

export const VacancyTier = {
  Top: 'top',
  Alternative: 'alternative',
} as const;
export type VacancyTierValue = (typeof VacancyTier)[keyof typeof VacancyTier];
export const VACANCY_TIERS = [VacancyTier.Top, VacancyTier.Alternative] as const;

export const VacancyTierFilter = {
  All: 'all',
  Top: VacancyTier.Top,
  Alternative: VacancyTier.Alternative,
} as const;
export type VacancyTierFilterValue =
  (typeof VacancyTierFilter)[keyof typeof VacancyTierFilter];

export function parseVacancyTier(raw?: string | null): VacancyTierValue {
  const normalized = String(raw || '').trim().toLowerCase();
  return normalized === VacancyTier.Alternative
    ? VacancyTier.Alternative
    : VacancyTier.Top;
}

export function parseVacancyTierFilter(
  raw?: string | null
): VacancyTierFilterValue {
  const normalized = String(raw || '').trim().toLowerCase();
  if (normalized === VacancyTier.Top) return VacancyTierFilter.Top;
  if (normalized === VacancyTier.Alternative) return VacancyTierFilter.Alternative;
  return VacancyTierFilter.All;
}

export const VacancyStatus = {
  Pendiente: 'Pendiente',
  ProcesoIniciado: 'Proceso iniciado',
  Entrevista: 'Entrevista',
  NoAplico: 'No aplicó',
  DescartadoPorInaccion: 'Descartado por inacción',
  CerradaExpirada: 'Cerrada / Expirada',
  OfertaContratado: 'Oferta / Contratado',
} as const;
export type VacancyStatusValue =
  (typeof VacancyStatus)[keyof typeof VacancyStatus];

export const VACANCY_STATUSES = [
  VacancyStatus.Pendiente,
  VacancyStatus.ProcesoIniciado,
  VacancyStatus.Entrevista,
  VacancyStatus.NoAplico,
  VacancyStatus.DescartadoPorInaccion,
  VacancyStatus.CerradaExpirada,
  VacancyStatus.OfertaContratado,
] as const;

export type VacancyStatusField = VacancyStatusValue | string;

export function isPendingStatus(status?: string | null): boolean {
  const trimmed = String(status || '').trim();
  return trimmed === '' || trimmed.toLowerCase() === VacancyStatus.Pendiente.toLowerCase();
}

export const AppliedFlag = {
  Yes: 'Sí',
  No: 'No',
} as const;
export type AppliedFlagValue = (typeof AppliedFlag)[keyof typeof AppliedFlag];

export const VacancyFilter = {
  All: 'all',
  Pendiente: 'pendiente',
  Aplicadas: 'aplicadas',
  Entrevista: 'entrevista',
  NoAplico: 'no_aplico',
  Other: 'other',
} as const;
export type VacancyFilterValue =
  (typeof VacancyFilter)[keyof typeof VacancyFilter];
export const VACANCY_FILTERS = [
  VacancyFilter.All,
  VacancyFilter.Pendiente,
  VacancyFilter.Aplicadas,
  VacancyFilter.Entrevista,
  VacancyFilter.NoAplico,
  VacancyFilter.Other,
] as const;

export function parseVacancyFilter(raw?: string | null): VacancyFilterValue {
  const normalized = String(raw || '').trim().toLowerCase();
  switch (normalized) {
    case VacancyFilter.Pendiente:
      return VacancyFilter.Pendiente;
    case VacancyFilter.Aplicadas:
      return VacancyFilter.Aplicadas;
    case VacancyFilter.Entrevista:
      return VacancyFilter.Entrevista;
    case VacancyFilter.NoAplico:
      return VacancyFilter.NoAplico;
    case VacancyFilter.Other:
      return VacancyFilter.Other;
    default:
      return VacancyFilter.All;
  }
}

export const ReminderSlot = {
  Morning: 'morning',
  Evening: 'evening',
  Manual: 'manual',
} as const;
export type ReminderSlotValue =
  (typeof ReminderSlot)[keyof typeof ReminderSlot];

export const NotificationKind = {
  NewVacancies: 'new_vacancies',
  ReminderMorning: 'reminder_morning',
  ReminderEvening: 'reminder_evening',
  ReminderManual: 'reminder_manual',
  Test: 'test',
} as const;
export type NotificationKindValue =
  (typeof NotificationKind)[keyof typeof NotificationKind];

export function mapReminderSlotToNotificationKind(
  slot: ReminderSlotValue
): NotificationKindValue {
  switch (slot) {
    case ReminderSlot.Morning:
      return NotificationKind.ReminderMorning;
    case ReminderSlot.Evening:
      return NotificationKind.ReminderEvening;
    case ReminderSlot.Manual:
      return NotificationKind.ReminderManual;
  }
}

export const SearchAuditStatus = {
  Ok: 'ok',
  ZeroResults: 'zero_results',
  Checked: 'checked',
  Empty: 'empty',
  BlockedLogin: 'blocked_login',
  Error: 'error',
} as const;
export type SearchAuditStatusValue =
  (typeof SearchAuditStatus)[keyof typeof SearchAuditStatus];

export const ACTIVE_SEARCH_AUDIT_STATUSES: ReadonlySet<string> = new Set([
  SearchAuditStatus.Ok,
  SearchAuditStatus.ZeroResults,
  SearchAuditStatus.Checked,
  SearchAuditStatus.Empty,
]);

export function isActiveSearchAuditStatus(status?: string | null): boolean {
  const normalized = String(status || '').trim().toLowerCase();
  return ACTIVE_SEARCH_AUDIT_STATUSES.has(normalized);
}

export const VacancyDocumentType = {
  CvPdf: 'cv_pdf',
  CvDocx: 'cv_docx',
  CoverLetterPdf: 'cover_letter_pdf',
} as const;
export type VacancyDocumentTypeValue =
  (typeof VacancyDocumentType)[keyof typeof VacancyDocumentType];
export const VACANCY_DOCUMENT_TYPES = [
  VacancyDocumentType.CvPdf,
  VacancyDocumentType.CvDocx,
  VacancyDocumentType.CoverLetterPdf,
] as const;

export function parseVacancyDocumentType(
  raw?: string | null
): VacancyDocumentTypeValue | null {
  const normalized = String(raw || '').trim().toLowerCase();
  switch (normalized) {
    case VacancyDocumentType.CvPdf:
      return VacancyDocumentType.CvPdf;
    case VacancyDocumentType.CvDocx:
      return VacancyDocumentType.CvDocx;
    case VacancyDocumentType.CoverLetterPdf:
      return VacancyDocumentType.CoverLetterPdf;
    default:
      return null;
  }
}
