import { describe, expect, it } from 'vitest';
import {
  CLOSED_DOCS_RETENTION_DAYS,
  DEFAULT_HISTORY_RETENTION_DAYS,
  MAX_RETENTION_DAYS,
  MIN_RETENTION_DAYS,
  clampRetentionDays,
  computeRetentionCutoffIso,
  isClosedOrNegativeStatus,
  isProtectedActiveProcessStatus,
} from '@/domain/retention-rules';

describe('retention rules', () => {
  it('computes 60-day and 30-day cutoffs accurately', () => {
    expect(DEFAULT_HISTORY_RETENTION_DAYS).toBe(60);
    expect(CLOSED_DOCS_RETENTION_DAYS).toBe(30);
    expect(computeRetentionCutoffIso('2026-12-26', 60)).toBe('2026-10-27');
    expect(computeRetentionCutoffIso('2026-12-26', 30)).toBe('2026-11-26');
  });

  it('clamps retention days within safe bounds', () => {
    expect(clampRetentionDays(undefined)).toBe(DEFAULT_HISTORY_RETENTION_DAYS);
    expect(clampRetentionDays(null)).toBe(DEFAULT_HISTORY_RETENTION_DAYS);
    expect(clampRetentionDays(Number.NaN)).toBe(DEFAULT_HISTORY_RETENTION_DAYS);
    expect(clampRetentionDays(1)).toBe(MIN_RETENTION_DAYS);
    expect(clampRetentionDays(9999)).toBe(MAX_RETENTION_DAYS);
    expect(clampRetentionDays(45.4)).toBe(45);
  });

  it('protects active interview and offer processes from retention deletion', () => {
    expect(isProtectedActiveProcessStatus('Entrevista')).toBe(true);
    expect(isProtectedActiveProcessStatus('En proceso / Entrevista')).toBe(true);
    expect(isProtectedActiveProcessStatus('Oferta / Contratado')).toBe(true);
    expect(isProtectedActiveProcessStatus('Pendiente')).toBe(false);
    expect(isProtectedActiveProcessStatus('Proceso iniciado')).toBe(false);
    expect(isProtectedActiveProcessStatus('No aplicó')).toBe(false);
  });

  it('identifies closed or negative statuses eligible for 30-day document cleanup', () => {
    expect(isClosedOrNegativeStatus('No aplicó')).toBe(true);
    expect(isClosedOrNegativeStatus('Descartado por inacción')).toBe(true);
    expect(isClosedOrNegativeStatus('Cerrada / Expirada')).toBe(true);
    expect(isClosedOrNegativeStatus('Rechazado')).toBe(true);
    expect(isClosedOrNegativeStatus('Pendiente')).toBe(false);
    expect(isClosedOrNegativeStatus('Entrevista')).toBe(false);
  });
});
