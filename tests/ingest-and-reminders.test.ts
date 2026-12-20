import { describe, expect, it } from 'vitest';
import {
  AppliedFlag,
  ReminderSlot,
  SearchAuditStatus,
  VacancyStatus,
  VacancyTier,
  buildReminderDedupeKey,
  buildReminderMessage,
  classifyPendingVacancies,
  collectIngestCandidateKeys,
  countActiveSearchAuditPortals,
  deduplicateIngestCandidates,
} from '@/domain';
import { normalizeCompanyTitle, normalizeUrl } from '@/lib/normalize';

describe('ingest batch deduplication and portal audit counting', () => {
  it('deduplicates by normalized URL and company+title against existing and within batch', () => {
    const { candidates, batchUrls, batchCompanyTitles } = collectIngestCandidateKeys({
      top3: [
        {
          company: 'Acme S.A.S.',
          title: 'Soporte TI Junior',
          url: 'https://co.computrabajo.com/job/1?utm_source=x',
        },
        {
          company: 'ACME Colombia',
          title: 'Junior Soporte TI',
          url: 'https://other-portal.com/job/99',
        },
        {
          company: 'Beta Tech',
          title: 'QA Junior',
          url: 'https://co.elempleo.com/job/2',
        },
      ],
      alternatives: [
        {
          company: 'Gamma Corp',
          title: 'Auxiliar Sistemas',
          url: 'https://linkedin.com/jobs/view/3',
        },
      ],
      dateStr: '2026-12-20',
      normalizers: { normalizeUrl, normalizeCompanyTitle },
    });

    expect(batchUrls.size).toBe(4);
    expect(batchCompanyTitles.size).toBe(3);

    const { itemsToInsert, skippedCount } = deduplicateIngestCandidates({
      candidates,
      dateStr: '2026-12-20',
      existingUrls: ['https://linkedin.com/jobs/view/3'],
      existingCompanyTitles: [],
    });

    expect(skippedCount).toBe(2); // duplicate CT within batch + existing URL
    expect(itemsToInsert).toHaveLength(2);
    expect(itemsToInsert[0].tier).toBe(VacancyTier.Top);
    expect(itemsToInsert[0].status).toBe(VacancyStatus.Pendiente);
    expect(itemsToInsert[0].applied).toBe(AppliedFlag.No);
    expect(itemsToInsert[1].company).toBe('Beta Tech');
  });

  it('counts ok, zero_results, checked, and empty portals while excluding errors/blocks', () => {
    const count = countActiveSearchAuditPortals([
      { portal: 'Computrabajo', status: SearchAuditStatus.Ok },
      { portal: 'ElEmpleo', status: SearchAuditStatus.ZeroResults },
      { portal: 'Magneto', status: SearchAuditStatus.Checked },
      { portal: 'Indeed', status: SearchAuditStatus.Empty },
      { portal: 'Jooble', status: SearchAuditStatus.BlockedLogin },
      { portal: 'SPE', status: SearchAuditStatus.Error },
      null,
    ]);
    expect(count).toBe(4);
  });
});

describe('reminder classification, messages, and dedupe keys', () => {
  it('classifies fresh, standard, and expiring-soon pending vacancies per user', () => {
    const grouped = classifyPendingVacancies(
      [
        { userId: 1, batchDate: '2026-12-19' }, // age 1 -> fresh
        { userId: 1, batchDate: '2026-12-09' }, // age 11 -> expiring soon
        { userId: 2, batchDate: '2026-12-14' }, // age 6 -> standard
        { userId: 2, batchDate: '2026-12-01' }, // age 19 -> >= inactivityDays
      ],
      '2026-12-20',
      14
    );

    expect(grouped.get(1)).toEqual({
      pendingCount: 2,
      freshCount: 1,
      expiringSoonCount: 1,
    });
    expect(grouped.get(2)).toEqual({
      pendingCount: 2,
      freshCount: 0,
      expiringSoonCount: 0,
    });
  });

  it('builds prioritized Spanish messages for expiring, fresh, and standard reminders', () => {
    expect(
      buildReminderMessage({ pendingCount: 3, freshCount: 1, expiringSoonCount: 2 }).title
    ).toContain('2 vacantes por vencer');
    expect(
      buildReminderMessage({ pendingCount: 2, freshCount: 1, expiringSoonCount: 0 }).title
    ).toContain('1 vacante reciente');
    expect(
      buildReminderMessage({ pendingCount: 4, freshCount: 0, expiringSoonCount: 0 }).title
    ).toContain('4 vacantes pendientes');
  });

  it('generates deterministic dedupe keys for scheduled runs and unique manual keys', () => {
    expect(
      buildReminderDedupeKey({
        slot: ReminderSlot.Morning,
        userId: 9,
        todayIso: '2026-12-20',
        executionId: 'exec-123',
      })
    ).toBe('reminder_exec:exec-123:9');

    expect(
      buildReminderDedupeKey({
        slot: ReminderSlot.Evening,
        userId: 9,
        todayIso: '2026-12-20',
      })
    ).toBe('reminder_slot:9:2026-12-20:evening');

    expect(
      buildReminderDedupeKey({
        slot: ReminderSlot.Manual,
        userId: 9,
        todayIso: '2026-12-20',
        nonce: 'abc1',
      })
    ).toBe('reminder_manual:9:abc1');
  });
});
