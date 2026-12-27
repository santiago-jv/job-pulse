/**
 * Pure domain rules for rolling database history & document retention.
 * Zero framework or database imports are permitted inside src/domain/.
 */

export const DEFAULT_HISTORY_RETENTION_DAYS = 60;
export const CLOSED_DOCS_RETENTION_DAYS = 30;
export const MIN_RETENTION_DAYS = 14;
export const MAX_RETENTION_DAYS = 365;

export function clampRetentionDays(
  raw?: number | null,
  fallback = DEFAULT_HISTORY_RETENTION_DAYS
): number {
  if (raw === null || raw === undefined) return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  const rounded = Math.round(num);
  return Math.min(Math.max(rounded, MIN_RETENTION_DAYS), MAX_RETENTION_DAYS);
}

export function computeRetentionCutoffIso(
  todayIso: string,
  retentionDays = DEFAULT_HISTORY_RETENTION_DAYS
): string {
  const safeDays = clampRetentionDays(retentionDays);
  const dt = new Date(`${todayIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - safeDays);
  return dt.toISOString().slice(0, 10);
}

export function isProtectedActiveProcessStatus(status?: string | null): boolean {
  const norm = String(status || '').trim().toLowerCase();
  return (
    norm.includes('entrevista') ||
    norm.includes('oferta') ||
    norm.includes('contratad')
  );
}

export function isClosedOrNegativeStatus(status?: string | null): boolean {
  const norm = String(status || '').trim().toLowerCase();
  return (
    norm.includes('no aplic') ||
    norm.includes('inacci') ||
    norm.includes('cerrada') ||
    norm.includes('expirada') ||
    norm.includes('rechazad')
  );
}
