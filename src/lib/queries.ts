import { and, desc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { getDb, pushSubscriptions, users, vacancies, vacancyDocuments } from '@/db';
import { DAYS_INACTIVE_ARCHIVE, getColombiaDateStr } from './normalize';
import {
  VacancyFilter,
  VacancyTier,
  VacancyTierFilter,
  computeAdoptionRate,
  computeCandidateScore,
  parseVacancyFilter,
  parseVacancyTierFilter,
  type VacancyDocumentTypeValue,
} from '@/domain';

export interface CursorPoint {
  batchDate: string;
  id: number;
}

export interface VacancyDocumentMeta {
  id: number;
  vacancyId: number;
  docType: VacancyDocumentTypeValue;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  tailoredHeadline: string;
  strategySummary: string;
  studyBeforeInterview: string;
}

export interface VacancyListItem {
  id: number;
  tier: string;
  batchDate: string;
  company: string;
  title: string;
  city: string;
  salary: string;
  platform: string;
  datePosted: string;
  url: string;
  quickPitch: string;
  status: string;
  applied: string;
  appliedDate: string;
  feedback: string;
  processStatus: string;
  autoMarkedApplied: boolean;
  clickCount: number;
  documents: VacancyDocumentMeta[];
}

export interface CandidateMetricsSummary {
  slug: string;
  name: string;
  shortName: string;
  email: string;
  profileTitle: string;
  role: string;
  activated: boolean;
  lastSeenAt: string | null;
  totalSent: number;
  pendienteRaw: number;
  pendiente: number; // recent <= 14d for ranking/inaction metric
  applied: number;
  noAplico: number;
  entrevista: number;
  ofertas: number;
  descartadoInaccion: number;
  other: number;
  withFeedback: number;
  autoMarkedCount: number;
  clickThroughCount: number;
  adoptionRate: number;
  score: number;
  lastVacancyDate: string | null;
  pushDevicesCount: number;
}

export function getInactivityCutoffIso(days = DAYS_INACTIVE_ARCHIVE): string {
  const todayIso = getColombiaDateStr();
  const dt = new Date(`${todayIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - days);
  return dt.toISOString().slice(0, 10);
}

export function parseCursor(cursor?: string | null): CursorPoint | null {
  if (!cursor) return null;
  const parts = String(cursor).split('|');
  if (parts.length !== 2) return null;
  const batchDate = parts[0].trim();
  const id = Number(parts[1]);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(batchDate) || !Number.isInteger(id) || id <= 0) {
    return null;
  }
  return { batchDate, id };
}

export function encodeCursor(batchDate: string, id: number): string {
  return `${batchDate}|${id}`;
}

const NOT_NEGATIVE_STATUS_SQL = sql`(
  lower(${vacancies.status}) NOT LIKE '%no aplic%'
  AND lower(${vacancies.status}) NOT LIKE '%descartad%'
  AND lower(${vacancies.status}) NOT LIKE '%cerrada%'
  AND lower(${vacancies.status}) NOT LIKE '%expirada%'
)`;

const IS_APPLIED_SQL = sql`(
  ${NOT_NEGATIVE_STATUS_SQL} AND (
    lower(${vacancies.status}) LIKE '%proceso%'
    OR lower(${vacancies.status}) LIKE '%aplic%'
    OR lower(${vacancies.status}) LIKE '%postulad%'
    OR lower(${vacancies.status}) LIKE '%entrevista%'
    OR lower(${vacancies.status}) LIKE '%oferta%'
    OR lower(${vacancies.status}) LIKE '%contratad%'
    OR lower(${vacancies.applied}) IN ('sí', 'si', 'yes', 'true')
  )
)`;

const IS_ENTREVISTA_SQL = sql`(lower(${vacancies.status}) LIKE '%entrevista%')`;
const IS_OFERTA_SQL = sql`(lower(${vacancies.status}) LIKE '%oferta%' OR lower(${vacancies.status}) LIKE '%contratad%')`;
const IS_NO_APLICO_SQL = sql`(lower(${vacancies.status}) LIKE '%no aplic%')`;
const IS_PENDIENTE_RAW_SQL = sql`(
  NOT ${IS_APPLIED_SQL}
  AND NOT ${IS_NO_APLICO_SQL}
  AND (lower(trim(${vacancies.status})) = 'pendiente' OR trim(${vacancies.status}) = '')
)`;

export interface AdminOverviewTotals {
  totalCandidates: number;
  activatedCandidates: number;
  totalSent: number;
  totalApplied: number;
  totalPendiente: number;
  totalEntrevista: number;
  totalAutoMarked: number;
  avgAdoptionRate: number;
}

export function computeAdminOverviewTotals(
  candidates: CandidateMetricsSummary[]
): AdminOverviewTotals {
  return {
    totalCandidates: candidates.length,
    activatedCandidates: candidates.filter((c) => c.activated).length,
    totalSent: candidates.reduce((s, c) => s + c.totalSent, 0),
    totalApplied: candidates.reduce((s, c) => s + c.applied, 0),
    totalPendiente: candidates.reduce((s, c) => s + c.pendiente, 0),
    totalEntrevista: candidates.reduce((s, c) => s + c.entrevista, 0),
    totalAutoMarked: candidates.reduce((s, c) => s + c.autoMarkedCount, 0),
    avgAdoptionRate:
      candidates.length > 0
        ? Math.round(
            candidates.reduce((s, c) => s + c.adoptionRate, 0) / candidates.length
          )
        : 0,
  };
}

export function getVacancyStatusFilterCondition(statusFilter?: string | null): SQL | null {
  const f = parseVacancyFilter(statusFilter);
  switch (f) {
    case VacancyFilter.Pendiente:
      return IS_PENDIENTE_RAW_SQL;
    case VacancyFilter.Aplicadas:
      return IS_APPLIED_SQL;
    case VacancyFilter.Entrevista:
      return IS_ENTREVISTA_SQL;
    case VacancyFilter.NoAplico:
      return IS_NO_APLICO_SQL;
    case VacancyFilter.Other:
      return sql`(NOT ${IS_APPLIED_SQL} AND NOT ${IS_NO_APLICO_SQL} AND NOT ${IS_PENDIENTE_RAW_SQL})`;
    case VacancyFilter.All:
      return null;
  }
}

export async function queryUserVacanciesPage(params: {
  userId: number;
  limit?: number;
  cursor?: string | null;
  status?: string | null;
  tier?: string | null;
  q?: string | null;
}): Promise<{
  items: VacancyListItem[];
  nextCursor: string | null;
  hasMore: boolean;
  filteredTotal: number;
}> {
  const db = getDb();
  const safeLimit = Math.min(Math.max(Number(params.limit) || 20, 1), 50);
  const parsedCursor = parseCursor(params.cursor);

  const baseConditions: SQL[] = [eq(vacancies.userId, params.userId)];

  const tier = parseVacancyTierFilter(params.tier);
  if (tier !== VacancyTierFilter.All) {
    baseConditions.push(eq(vacancies.tier, tier));
  }

  const statusCond = getVacancyStatusFilterCondition(params.status);
  if (statusCond) {
    baseConditions.push(statusCond);
  }

  const queryText = String(params.q || '').trim();
  if (queryText) {
    const pattern = `%${queryText}%`;
    const searchOr = or(
      ilike(vacancies.title, pattern),
      ilike(vacancies.company, pattern),
      ilike(vacancies.city, pattern),
      ilike(vacancies.platform, pattern),
      ilike(vacancies.feedback, pattern)
    );
    if (searchOr) {
      baseConditions.push(searchOr);
    }
  }

  const countWhere = and(...baseConditions);
  const pageConditions = [...baseConditions];
  if (parsedCursor) {
    pageConditions.push(
      sql`(${vacancies.batchDate} < ${parsedCursor.batchDate} OR (${vacancies.batchDate} = ${parsedCursor.batchDate} AND ${vacancies.id} < ${parsedCursor.id}))`
    );
  }

  const [rows, countRows] = await Promise.all([
    db
      .select({
        id: vacancies.id,
        tier: vacancies.tier,
        batchDate: vacancies.batchDate,
        company: vacancies.company,
        title: vacancies.title,
        city: vacancies.city,
        salary: vacancies.salary,
        platform: vacancies.platform,
        datePosted: vacancies.datePosted,
        url: vacancies.url,
        quickPitch: vacancies.quickPitch,
        status: vacancies.status,
        applied: vacancies.applied,
        appliedDate: vacancies.appliedDate,
        feedback: vacancies.feedback,
        processStatus: vacancies.processStatus,
        autoMarkedApplied: vacancies.autoMarkedApplied,
        clickCount: vacancies.clickCount,
      })
      .from(vacancies)
      .where(and(...pageConditions))
      .orderBy(desc(vacancies.batchDate), desc(vacancies.id))
      .limit(safeLimit + 1),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(vacancies)
      .where(countWhere),
  ]);

  const hasMore = rows.length > safeLimit;
  const rawItems = hasMore ? rows.slice(0, safeLimit) : rows;
  const lastItem = rawItems[rawItems.length - 1];
  const nextCursor =
    hasMore && lastItem ? encodeCursor(lastItem.batchDate, lastItem.id) : null;

  const docsByVacancy = new Map<number, VacancyDocumentMeta[]>();
  if (rawItems.length > 0) {
    const ids = rawItems.map((r) => r.id);
    const docRows = await db
      .select({
        id: vacancyDocuments.id,
        vacancyId: vacancyDocuments.vacancyId,
        docType: vacancyDocuments.docType,
        fileName: vacancyDocuments.fileName,
        mimeType: vacancyDocuments.mimeType,
        sizeBytes: vacancyDocuments.sizeBytes,
        tailoredHeadline: vacancyDocuments.tailoredHeadline,
        strategySummary: vacancyDocuments.strategySummary,
        studyBeforeInterview: vacancyDocuments.studyBeforeInterview,
      })
      .from(vacancyDocuments)
      .where(inArray(vacancyDocuments.vacancyId, ids));

    for (const d of docRows) {
      const list = docsByVacancy.get(d.vacancyId) ?? [];
      list.push(d);
      docsByVacancy.set(d.vacancyId, list);
    }
  }

  const items: VacancyListItem[] = rawItems.map((r) => ({
    ...r,
    documents: docsByVacancy.get(r.id) ?? [],
  }));

  return {
    items,
    nextCursor,
    hasMore,
    filteredTotal: Number(countRows[0]?.cnt || 0),
  };
}

function buildMetricsAggSelect(cutoffIso: string) {
  return {
    totalSent: sql<number>`count(${vacancies.id})::int`,
    pendienteRaw: sql<number>`count(*) filter (where ${IS_PENDIENTE_RAW_SQL})::int`,
    pendienteRecent: sql<number>`count(*) filter (where ${IS_PENDIENTE_RAW_SQL} and ${vacancies.batchDate} >= ${cutoffIso})::int`,
    applied: sql<number>`count(*) filter (where ${IS_APPLIED_SQL})::int`,
    entrevista: sql<number>`count(*) filter (where ${IS_ENTREVISTA_SQL})::int`,
    ofertas: sql<number>`count(*) filter (where ${IS_OFERTA_SQL})::int`,
    noAplico: sql<number>`count(*) filter (where ${IS_NO_APLICO_SQL})::int`,
    descartadoInaccion: sql<number>`count(*) filter (where lower(${vacancies.status}) like '%inacci%' or (${IS_PENDIENTE_RAW_SQL} and ${vacancies.batchDate} < ${cutoffIso}))::int`,
    other: sql<number>`count(*) filter (where not ${IS_APPLIED_SQL} and not ${IS_NO_APLICO_SQL} and not ${IS_PENDIENTE_RAW_SQL})::int`,
    withFeedback: sql<number>`count(*) filter (where length(trim(coalesce(${vacancies.feedback}, ''))) > 0)::int`,
    autoMarkedCount: sql<number>`count(*) filter (where ${vacancies.autoMarkedApplied} = true)::int`,
    clickThroughCount: sql<number>`count(*) filter (where ${vacancies.clickCount} > 0)::int`,
    lastVacancyDate: sql<string | null>`max(${vacancies.batchDate})`,
  };
}

function formatAggRowToMetrics(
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
  agg?: {
    totalSent?: number;
    pendienteRaw?: number;
    pendienteRecent?: number;
    applied?: number;
    entrevista?: number;
    ofertas?: number;
    noAplico?: number;
    descartadoInaccion?: number;
    other?: number;
    withFeedback?: number;
    autoMarkedCount?: number;
    clickThroughCount?: number;
    lastVacancyDate?: string | null;
  },
  pushDevicesCount = 0
): CandidateMetricsSummary {
  const totalSent = Number(agg?.totalSent || 0);
  const pendienteRaw = Number(agg?.pendienteRaw || 0);
  const pendiente = Number(agg?.pendienteRecent || 0);
  const applied = Number(agg?.applied || 0);
  const entrevista = Number(agg?.entrevista || 0);
  const ofertas = Number(agg?.ofertas || 0);
  const noAplico = Number(agg?.noAplico || 0);
  const descartadoInaccion = Number(agg?.descartadoInaccion || 0);
  const other = Number(agg?.other || 0);
  const withFeedback = Number(agg?.withFeedback || 0);
  const autoMarkedCount = Number(agg?.autoMarkedCount || 0);
  const clickThroughCount = Number(agg?.clickThroughCount || 0);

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
    pendienteRaw,
    pendiente,
    applied,
    noAplico,
    entrevista,
    ofertas,
    descartadoInaccion,
    other,
    withFeedback,
    autoMarkedCount,
    clickThroughCount,
    adoptionRate,
    score,
    lastVacancyDate: agg?.lastVacancyDate ?? null,
    pushDevicesCount,
  };
}

export async function getCandidateMetricsSql(user: {
  id: number;
  slug: string;
  fullName: string;
  shortName: string;
  email: string;
  profileTitle: string;
  role: string;
  passwordHash: string | null;
  lastSeenAt: Date | null;
}): Promise<CandidateMetricsSummary> {
  const db = getDb();
  const cutoffIso = getInactivityCutoffIso();
  const [[agg], [pushAgg]] = await Promise.all([
    db
      .select(buildMetricsAggSelect(cutoffIso))
      .from(vacancies)
      .where(and(eq(vacancies.userId, user.id), eq(vacancies.tier, VacancyTier.Top))),
    db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.userId, user.id),
          eq(pushSubscriptions.isActive, true)
        )
      ),
  ]);

  return formatAggRowToMetrics(user, agg, Number(pushAgg?.cnt || 0));
}

export async function getAllCandidatesMetricsSql(): Promise<CandidateMetricsSummary[]> {
  const db = getDb();
  const cutoffIso = getInactivityCutoffIso();

  const [activeUsers, aggRows, pushRows] = await Promise.all([
    db.select().from(users).where(eq(users.isActive, true)),
    db
      .select({
        userId: vacancies.userId,
        ...buildMetricsAggSelect(cutoffIso),
      })
      .from(vacancies)
      .where(eq(vacancies.tier, VacancyTier.Top))
      .groupBy(vacancies.userId),
    db
      .select({
        userId: pushSubscriptions.userId,
        cnt: sql<number>`count(*)::int`,
      })
      .from(pushSubscriptions)
      .where(eq(pushSubscriptions.isActive, true))
      .groupBy(pushSubscriptions.userId),
  ]);

  const aggMap = new Map<number, (typeof aggRows)[number]>();
  for (const r of aggRows) {
    aggMap.set(r.userId, r);
  }

  const pushMap = new Map<number, number>();
  for (const p of pushRows) {
    pushMap.set(p.userId, Number(p.cnt || 0));
  }

  return activeUsers
    .map((u) => formatAggRowToMetrics(u, aggMap.get(u.id), pushMap.get(u.id) || 0))
    .sort((a, b) => b.score - a.score || b.adoptionRate - a.adoptionRate);
}
