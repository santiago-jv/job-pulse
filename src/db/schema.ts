import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import {
  AppliedFlag,
  PasswordTokenPurpose,
  UserRole,
  VacancyStatus,
  VacancyTier,
  type NotificationKindValue,
  type PasswordTokenPurposeValue,
  type UserRoleValue,
  type VacancyDocumentTypeValue,
  type VacancyTierValue,
} from '@/domain/enums';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  fullName: text('full_name').notNull(),
  shortName: text('short_name').notNull(),
  email: text('email').notNull().unique(),
  profileTitle: text('profile_title').notNull().default(''),
  role: text('role').$type<UserRoleValue>().notNull().default(UserRole.Candidate),
  passwordHash: text('password_hash'),
  isActive: boolean('is_active').notNull().default(true),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const passwordTokens = pgTable(
  'password_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    purpose: text('purpose')
      .$type<PasswordTokenPurposeValue>()
      .notNull()
      .default(PasswordTokenPurpose.Activation),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('password_tokens_user_idx').on(table.userId)]
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull().unique(),
    userAgent: text('user_agent').notNull().default(''),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }).defaultNow().notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('refresh_tokens_user_idx').on(table.userId)]
);

export const vacancies = pgTable(
  'vacancies',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    candidateSlug: text('candidate_slug').notNull(),
    tier: text('tier').$type<VacancyTierValue>().notNull().default(VacancyTier.Top),
    batchDate: text('batch_date').notNull(), // YYYY-MM-DD (Colombia)
    company: text('company').notNull(),
    title: text('title').notNull(),
    city: text('city').notNull().default(''),
    salary: text('salary').notNull().default('A convenir'),
    platform: text('platform').notNull().default(''),
    datePosted: text('date_posted').notNull().default(''),
    url: text('url').notNull(),
    normalizedUrl: text('normalized_url').notNull(),
    normalizedCompanyTitle: text('normalized_company_title').notNull(),
    sourceUrl: text('source_url').notNull().default(''),
    quickPitch: text('quick_pitch').notNull().default(''),
    status: text('status').notNull().default(VacancyStatus.Pendiente),
    applied: text('applied').notNull().default(AppliedFlag.No),
    appliedDate: text('applied_date').notNull().default(''),
    feedback: text('feedback').notNull().default(''),
    processStatus: text('process_status').notNull().default(VacancyStatus.Pendiente),
    autoMarkedApplied: boolean('auto_marked_applied').notNull().default(false),
    clickedAt: timestamp('clicked_at', { withTimezone: true }),
    clickCount: integer('click_count').notNull().default(0),
    legacyRowNumber: integer('legacy_row_number'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('vacancies_user_norm_url_idx').on(table.userId, table.normalizedUrl),
    index('vacancies_user_norm_ct_idx').on(table.userId, table.normalizedCompanyTitle),
    index('vacancies_candidate_date_idx').on(table.candidateSlug, table.batchDate),
    index('vacancies_user_date_id_idx').on(table.userId, table.batchDate, table.id),
    index('vacancies_user_status_date_id_idx').on(
      table.userId,
      table.status,
      table.batchDate,
      table.id
    ),
  ]
);

export const exploredVacancies = pgTable(
  'explored_vacancies',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    candidateSlug: text('candidate_slug').notNull(),
    batchDate: text('batch_date').notNull(),
    type: text('type').notNull().default('Explorada'),
    company: text('company').notNull().default(''),
    title: text('title').notNull().default(''),
    city: text('city').notNull().default(''),
    salary: text('salary').notNull().default(''),
    platform: text('platform').notNull().default(''),
    url: text('url').notNull(),
    normalizedUrl: text('normalized_url').notNull(),
    notes: text('notes').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('explored_user_norm_url_idx').on(table.userId, table.normalizedUrl),
    index('explored_candidate_date_idx').on(table.candidateSlug, table.batchDate),
    index('explored_user_date_id_idx').on(table.userId, table.batchDate, table.id),
  ]
);

export const searchRuns = pgTable(
  'search_runs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    candidateSlug: text('candidate_slug').notNull(),
    runDate: text('run_date').notNull(), // YYYY-MM-DD
    topCount: integer('top_count').notNull().default(0),
    alternativesCount: integer('alternatives_count').notNull().default(0),
    exploredCount: integer('explored_count').notNull().default(0),
    portalsCheckedCount: integer('portals_checked_count').notNull().default(0),
    searchAudit: jsonb('search_audit').$type<unknown[]>().notNull().default([]),
    roadmap: jsonb('roadmap').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('search_runs_user_date_idx').on(table.userId, table.runDate)]
);

export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: text('user_agent').notNull().default(''),
    isActive: boolean('is_active').notNull().default(true),
    lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
    lastError: text('last_error').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('push_subscriptions_user_idx').on(table.userId)]
);

export const notificationLogs = pgTable(
  'notification_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').$type<NotificationKindValue>().notNull(),
    dedupeKey: text('dedupe_key').notNull().unique(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    targetUrl: text('target_url').notNull().default('/'),
    sentCount: integer('sent_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('notification_logs_user_created_idx').on(table.userId, table.createdAt)]
);

export const vacancyDocuments = pgTable(
  'vacancy_documents',
  {
    id: serial('id').primaryKey(),
    vacancyId: integer('vacancy_id')
      .notNull()
      .references(() => vacancies.id, { onDelete: 'cascade' }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    docType: text('doc_type').$type<VacancyDocumentTypeValue>().notNull(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull().default(0),
    contentBase64: text('content_base64').notNull(),
    tailoredHeadline: text('tailored_headline').notNull().default(''),
    strategySummary: text('strategy_summary').notNull().default(''),
    studyBeforeInterview: text('study_before_interview').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('vacancy_documents_vacancy_type_idx').on(table.vacancyId, table.docType),
    index('vacancy_documents_user_vacancy_idx').on(table.userId, table.vacancyId),
  ]
);

export type User = typeof users.$inferSelect;
export type Vacancy = typeof vacancies.$inferSelect;
export type ExploredVacancy = typeof exploredVacancies.$inferSelect;
export type SearchRun = typeof searchRuns.$inferSelect;
export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type NotificationLog = typeof notificationLogs.$inferSelect;
export type VacancyDocument = typeof vacancyDocuments.$inferSelect;
