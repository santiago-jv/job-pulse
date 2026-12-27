import { and, inArray, lt, not, or, isNotNull, sql } from 'drizzle-orm';
import {
  exploredVacancies,
  getDb,
  notificationLogs,
  passwordTokens,
  refreshTokens,
  searchRuns,
  vacancies,
  vacancyDocuments,
} from '@/db';
import {
  CLOSED_DOCS_RETENTION_DAYS,
  DEFAULT_HISTORY_RETENTION_DAYS,
  clampRetentionDays,
  computeRetentionCutoffIso,
} from '@/domain';
import { getColombiaDateStr } from './normalize';

const IS_PROTECTED_ACTIVE_SQL = sql`(
  lower(${vacancies.status}) LIKE '%entrevista%'
  OR lower(${vacancies.status}) LIKE '%oferta%'
  OR lower(${vacancies.status}) LIKE '%contratad%'
)`;

const IS_CLOSED_OR_NEG_SQL = sql`(
  lower(${vacancies.status}) LIKE '%no aplic%'
  OR lower(${vacancies.status}) LIKE '%inacci%'
  OR lower(${vacancies.status}) LIKE '%cerrada%'
  OR lower(${vacancies.status}) LIKE '%expirada%'
  OR lower(${vacancies.status}) LIKE '%rechazad%'
)`;

export interface RetentionCleanupOptions {
  retentionDays?: number;
  docsRetentionDays?: number;
  dryRun?: boolean;
  todayIso?: string;
}

export interface RetentionCleanupResult {
  dryRun: boolean;
  todayIso: string;
  retentionDays: number;
  docsRetentionDays: number;
  cutoffIso: string;
  docsCutoffIso: string;
  deleted: {
    vacancyDocuments: number;
    vacancies: number;
    exploredVacancies: number;
    searchRuns: number;
    notificationLogs: number;
    passwordTokens: number;
    refreshTokens: number;
  };
  protectedActiveVacanciesOlderThanCutoff: number;
}

export async function runHistoryRetentionCleanup(
  options: RetentionCleanupOptions = {}
): Promise<RetentionCleanupResult> {
  const db = getDb();
  const dryRun = Boolean(options.dryRun);
  const todayIso = options.todayIso || getColombiaDateStr();
  const retentionDays = clampRetentionDays(
    options.retentionDays,
    DEFAULT_HISTORY_RETENTION_DAYS
  );
  const docsRetentionDays = clampRetentionDays(
    options.docsRetentionDays,
    CLOSED_DOCS_RETENTION_DAYS
  );
  const cutoffIso = computeRetentionCutoffIso(todayIso, retentionDays);
  const docsCutoffIso = computeRetentionCutoffIso(todayIso, docsRetentionDays);
  const cutoffDate = new Date(`${cutoffIso}T00:00:00Z`);

  const staleVacanciesWhere = and(
    lt(vacancies.batchDate, cutoffIso),
    not(IS_PROTECTED_ACTIVE_SQL)
  );

  const staleDocsVacancyIdsSubquery = db
    .select({ id: vacancies.id })
    .from(vacancies)
    .where(
      or(
        staleVacanciesWhere,
        and(lt(vacancies.batchDate, docsCutoffIso), IS_CLOSED_OR_NEG_SQL)
      )
    );

  const staleDocsWhere = inArray(
    vacancyDocuments.vacancyId,
    staleDocsVacancyIdsSubquery
  );
  const staleExploredWhere = lt(exploredVacancies.batchDate, cutoffIso);
  const staleRunsWhere = lt(searchRuns.runDate, cutoffIso);
  const staleNotifsWhere = lt(notificationLogs.createdAt, cutoffDate);
  const stalePasswordTokensWhere = lt(passwordTokens.expiresAt, cutoffDate);
  const staleRefreshTokensWhere = or(
    lt(refreshTokens.expiresAt, cutoffDate),
    and(isNotNull(refreshTokens.revokedAt), lt(refreshTokens.revokedAt, cutoffDate))
  );

  const [protectedCountRow] = await db
    .select({ cnt: sql<number>`count(*)::int` })
    .from(vacancies)
    .where(and(lt(vacancies.batchDate, cutoffIso), IS_PROTECTED_ACTIVE_SQL));

  const protectedActiveVacanciesOlderThanCutoff = Number(
    protectedCountRow?.cnt || 0
  );

  if (dryRun) {
    const [
      [docsCount],
      [vacCount],
      [expCount],
      [runsCount],
      [notifCount],
      [pwCount],
      [refCount],
    ] = await Promise.all([
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(vacancyDocuments)
        .where(staleDocsWhere),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(vacancies)
        .where(staleVacanciesWhere),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(exploredVacancies)
        .where(staleExploredWhere),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(searchRuns)
        .where(staleRunsWhere),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(notificationLogs)
        .where(staleNotifsWhere),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(passwordTokens)
        .where(stalePasswordTokensWhere),
      db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(refreshTokens)
        .where(staleRefreshTokensWhere),
    ]);

    return {
      dryRun: true,
      todayIso,
      retentionDays,
      docsRetentionDays,
      cutoffIso,
      docsCutoffIso,
      deleted: {
        vacancyDocuments: Number(docsCount?.cnt || 0),
        vacancies: Number(vacCount?.cnt || 0),
        exploredVacancies: Number(expCount?.cnt || 0),
        searchRuns: Number(runsCount?.cnt || 0),
        notificationLogs: Number(notifCount?.cnt || 0),
        passwordTokens: Number(pwCount?.cnt || 0),
        refreshTokens: Number(refCount?.cnt || 0),
      },
      protectedActiveVacanciesOlderThanCutoff,
    };
  }

  // Delete documents before vacancies so closed-doc cleanup (30d) runs independently
  // and expired vacancies (>60d) also clean cleanly.
  const deletedDocs = await db
    .delete(vacancyDocuments)
    .where(staleDocsWhere)
    .returning({ id: vacancyDocuments.id });
  const deletedVacancies = await db
    .delete(vacancies)
    .where(staleVacanciesWhere)
    .returning({ id: vacancies.id });
  const deletedExplored = await db
    .delete(exploredVacancies)
    .where(staleExploredWhere)
    .returning({ id: exploredVacancies.id });
  const deletedRuns = await db
    .delete(searchRuns)
    .where(staleRunsWhere)
    .returning({ id: searchRuns.id });
  const deletedNotifs = await db
    .delete(notificationLogs)
    .where(staleNotifsWhere)
    .returning({ id: notificationLogs.id });
  const deletedPw = await db
    .delete(passwordTokens)
    .where(stalePasswordTokensWhere)
    .returning({ id: passwordTokens.id });
  const deletedRefresh = await db
    .delete(refreshTokens)
    .where(staleRefreshTokensWhere)
    .returning({ id: refreshTokens.id });

  return {
    dryRun: false,
    todayIso,
    retentionDays,
    docsRetentionDays,
    cutoffIso,
    docsCutoffIso,
    deleted: {
      vacancyDocuments: deletedDocs.length,
      vacancies: deletedVacancies.length,
      exploredVacancies: deletedExplored.length,
      searchRuns: deletedRuns.length,
      notificationLogs: deletedNotifs.length,
      passwordTokens: deletedPw.length,
      refreshTokens: deletedRefresh.length,
    },
    protectedActiveVacanciesOlderThanCutoff,
  };
}
