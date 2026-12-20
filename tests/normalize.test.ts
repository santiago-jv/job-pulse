import { describe, expect, it } from 'vitest';
import { AppliedFlag, VacancyStatus } from '@/domain/enums';
import {
  cleanCompany,
  cleanTitleTokens,
  formatDateSpanishShort,
  getColombiaDateStr,
  isAppliedStatus,
  mapStatusToAppliedFlag,
  normalizeCompanyTitle,
  normalizeDateToIso,
  normalizeUrl,
} from '@/lib/normalize';

describe('date normalization and formatting', () => {
  it('formats Colombia date as YYYY-MM-DD', () => {
    const dt = new Date('2026-12-20T03:00:00Z'); // 2026-12-19 22:00 COT
    expect(getColombiaDateStr(dt)).toBe('2026-12-19');
  });

  it('normalizes ISO, Spanish prose, and DD/MM/YYYY dates', () => {
    expect(normalizeDateToIso('2026-12-19T14:00:00Z')).toBe('2026-12-19');
    expect(normalizeDateToIso('27 de noviembre de 2026')).toBe('2026-11-27');
    expect(normalizeDateToIso('2 de diciembre de 2026 (Tarde)')).toBe('2026-12-02');
    expect(normalizeDateToIso('05/03/2026')).toBe('2026-03-05');
  });

  it('returns Spanish short labels for old dates', () => {
    expect(formatDateSpanishShort('2024-01-15')).toBe('15 ene 2024');
  });
});

describe('URL and entity normalization', () => {
  it('strips tracking params and sorts query parameters canonically', () => {
    const a = 'https://CO.COMPUTRABAJO.COM/ofertas/123/?utm_source=x&b=2&a=1&trk=abc';
    const b = 'https://co.computrabajo.com/ofertas/123?a=1&b=2';
    expect(normalizeUrl(a)).toBe(normalizeUrl(b));
  });

  it('falls back to lowercased trimmed string on invalid URLs', () => {
    expect(normalizeUrl('  NOT-A-URL/// ')).toBe('not-a-url');
    expect(normalizeUrl('')).toBe('');
  });

  it('normalizes company names and title tokens order-independently', () => {
    expect(cleanCompany('Acme Colombia S.A.S.')).toBe('acme');
    expect(cleanTitleTokens('Auxiliar de Sistemas en Barranquilla')).toEqual([
      'auxiliar',
      'sistemas',
    ]);
    expect(
      normalizeCompanyTitle('Acme S.A.S.', 'Soporte TI Junior Barranquilla')
    ).toBe(normalizeCompanyTitle('ACME Colombia', 'Junior Soporte TI'));
  });
});

describe('applied status helpers', () => {
  it('classifies statuses accurately', () => {
    expect(isAppliedStatus(VacancyStatus.ProcesoIniciado, AppliedFlag.No)).toBe(true);
    expect(isAppliedStatus(VacancyStatus.Entrevista, AppliedFlag.No)).toBe(true);
    expect(isAppliedStatus(VacancyStatus.OfertaContratado, AppliedFlag.No)).toBe(true);
    expect(isAppliedStatus(VacancyStatus.NoAplico, AppliedFlag.Yes)).toBe(false);
    expect(isAppliedStatus(VacancyStatus.CerradaExpirada, AppliedFlag.Yes)).toBe(false);
    expect(isAppliedStatus(VacancyStatus.Pendiente, AppliedFlag.Yes)).toBe(true);
    expect(isAppliedStatus(VacancyStatus.Pendiente, AppliedFlag.No)).toBe(false);
  });

  it('maps status to typed AppliedFlag', () => {
    expect(mapStatusToAppliedFlag(VacancyStatus.Entrevista)).toBe(AppliedFlag.Yes);
    expect(mapStatusToAppliedFlag(VacancyStatus.Pendiente)).toBe(AppliedFlag.No);
    expect(mapStatusToAppliedFlag(VacancyStatus.NoAplico)).toBe(AppliedFlag.No);
  });
});
