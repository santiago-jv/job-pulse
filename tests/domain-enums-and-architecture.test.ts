import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ACTIVE_SEARCH_AUDIT_STATUSES,
  AppliedFlag,
  NotificationKind,
  PASSWORD_TOKEN_PURPOSES,
  PasswordTokenPurpose,
  ReminderSlot,
  SearchAuditStatus,
  USER_ROLES,
  UserRole,
  VACANCY_DOCUMENT_TYPES,
  VACANCY_FILTERS,
  VACANCY_STATUSES,
  VACANCY_TIERS,
  VacancyDocumentType,
  VacancyFilter,
  VacancyStatus,
  VacancyTier,
  VacancyTierFilter,
  isActiveSearchAuditStatus,
  isAdminRole,
  isPendingStatus,
  mapReminderSlotToNotificationKind,
  parseUserRole,
  parseVacancyDocumentType,
  parseVacancyFilter,
  parseVacancyTier,
  parseVacancyTierFilter,
  resolvePasswordTokenPurpose,
} from '@/domain/enums';

const ROOT_DIR = path.resolve(__dirname, '..');

function walkTsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('domain enums wire contract', () => {
  it('defines canonical role values and helpers', () => {
    expect(USER_ROLES).toEqual(['candidate', 'admin']);
    expect(isAdminRole(UserRole.Admin)).toBe(true);
    expect(isAdminRole(UserRole.Candidate)).toBe(false);
    expect(isAdminRole(null)).toBe(false);
    expect(parseUserRole('ADMIN')).toBe(UserRole.Admin);
    expect(parseUserRole('unknown')).toBe(UserRole.Candidate);
  });

  it('defines password token purposes and resolver', () => {
    expect(PASSWORD_TOKEN_PURPOSES).toEqual(['activation', 'reset']);
    expect(resolvePasswordTokenPurpose(true)).toBe(PasswordTokenPurpose.Reset);
    expect(resolvePasswordTokenPurpose(false)).toBe(PasswordTokenPurpose.Activation);
  });

  it('defines vacancy tiers, filters, and statuses', () => {
    expect(VACANCY_TIERS).toEqual(['top', 'alternative']);
    expect(parseVacancyTier('alternative')).toBe(VacancyTier.Alternative);
    expect(parseVacancyTier('other')).toBe(VacancyTier.Top);

    expect(parseVacancyTierFilter('top')).toBe(VacancyTierFilter.Top);
    expect(parseVacancyTierFilter('alternative')).toBe(VacancyTierFilter.Alternative);
    expect(parseVacancyTierFilter('anything')).toBe(VacancyTierFilter.All);

    expect(VACANCY_FILTERS).toEqual([
      'all',
      'pendiente',
      'aplicadas',
      'entrevista',
      'no_aplico',
      'other',
    ]);
    expect(parseVacancyFilter('ENTREVISTA')).toBe(VacancyFilter.Entrevista);
    expect(parseVacancyFilter('bad')).toBe(VacancyFilter.All);

    expect(VACANCY_STATUSES).toContain(VacancyStatus.Pendiente);
    expect(VACANCY_STATUSES).toContain(VacancyStatus.ProcesoIniciado);
    expect(VACANCY_STATUSES).toContain(VacancyStatus.OfertaContratado);
    expect(AppliedFlag.Yes).toBe('Sí');
    expect(AppliedFlag.No).toBe('No');

    expect(isPendingStatus('')).toBe(true);
    expect(isPendingStatus(' pendiente ')).toBe(true);
    expect(isPendingStatus(VacancyStatus.ProcesoIniciado)).toBe(false);
  });

  it('maps reminder slots to notification kinds and validates audit statuses', () => {
    expect(mapReminderSlotToNotificationKind(ReminderSlot.Morning)).toBe(
      NotificationKind.ReminderMorning
    );
    expect(mapReminderSlotToNotificationKind(ReminderSlot.Evening)).toBe(
      NotificationKind.ReminderEvening
    );
    expect(mapReminderSlotToNotificationKind(ReminderSlot.Manual)).toBe(
      NotificationKind.ReminderManual
    );

    expect(ACTIVE_SEARCH_AUDIT_STATUSES.has(SearchAuditStatus.Ok)).toBe(true);
    expect(ACTIVE_SEARCH_AUDIT_STATUSES.has(SearchAuditStatus.ZeroResults)).toBe(true);
    expect(isActiveSearchAuditStatus('ZERO_RESULTS')).toBe(true);
    expect(isActiveSearchAuditStatus(SearchAuditStatus.BlockedLogin)).toBe(false);
    expect(isActiveSearchAuditStatus(SearchAuditStatus.Error)).toBe(false);
  });

  it('defines vacancy document types and parser', () => {
    expect(VACANCY_DOCUMENT_TYPES).toEqual(['cv_pdf', 'cv_docx', 'cover_letter_pdf']);
    expect(parseVacancyDocumentType('CV_PDF')).toBe(VacancyDocumentType.CvPdf);
    expect(parseVacancyDocumentType('cv_docx')).toBe(VacancyDocumentType.CvDocx);
    expect(parseVacancyDocumentType('cover_letter_pdf')).toBe(
      VacancyDocumentType.CoverLetterPdf
    );
    expect(parseVacancyDocumentType('unknown')).toBeNull();
  });
});

describe('architecture & clean-code guardrails', () => {
  it('keeps src/domain/ pure with zero framework or DB imports', () => {
    const domainFiles = walkTsFiles(path.join(ROOT_DIR, 'src/domain'));
    expect(domainFiles.length).toBeGreaterThanOrEqual(5);

    const forbiddenImports = [
      /@\/db/,
      /drizzle-orm/,
      /next\//,
      /nodemailer/,
      /web-push/,
      /@neondatabase/,
    ];

    const violations: string[] = [];
    for (const file of domainFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const re of forbiddenImports) {
        if (re.test(content)) {
          violations.push(`${path.relative(ROOT_DIR, file)} matches ${re}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('forbids raw domain string comparisons in api, lib, and components', () => {
    const targets = [
      ...walkTsFiles(path.join(ROOT_DIR, 'src/app/api')),
      ...walkTsFiles(path.join(ROOT_DIR, 'src/lib')),
      ...walkTsFiles(path.join(ROOT_DIR, 'src/components')),
      ...walkTsFiles(path.join(ROOT_DIR, 'src/app/admin')),
      ...walkTsFiles(path.join(ROOT_DIR, 'src/app/activar')),
    ];

    const forbiddenPatterns: Array<{ label: string; regex: RegExp }> = [
      { label: "raw ===/!== 'admin'", regex: /(===|!==)\s*'admin'/ },
      { label: "raw ===/!== 'candidate'", regex: /(===|!==)\s*'candidate'/ },
      { label: "raw ===/!== 'Pendiente'", regex: /(===|!==)\s*'Pendiente'/ },
      { label: "raw ===/!== 'Proceso iniciado'", regex: /(===|!==)\s*'Proceso iniciado'/ },
      { label: "raw ===/!== 'No aplicó'", regex: /(===|!==)\s*'No aplicó'/ },
      { label: "raw ===/!== 'activation'", regex: /(===|!==)\s*'activation'/ },
      { label: "raw ===/!== 'reset'", regex: /(===|!==)\s*'reset'/ },
      { label: "raw ===/!== 'morning'", regex: /(===|!==)\s*'morning'/ },
      { label: "raw ===/!== 'evening'", regex: /(===|!==)\s*'evening'/ },
      { label: "raw ===/!== 'manual'", regex: /(===|!==)\s*'manual'/ },
    ];

    const violations: string[] = [];
    for (const file of targets) {
      const content = fs.readFileSync(file, 'utf8');
      for (const rule of forbiddenPatterns) {
        if (rule.regex.test(content)) {
          violations.push(`${path.relative(ROOT_DIR, file)}: ${rule.label}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });
});
