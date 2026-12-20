import { and, eq, gte, sql } from 'drizzle-orm';
import { getDb, users, vacancies } from '@/db';
import {
  VacancyTier,
  buildReminderDedupeKey,
  buildReminderMessage,
  classifyPendingVacancies,
  mapReminderSlotToNotificationKind,
  type ReminderSlotValue,
} from '@/domain';
import { DAYS_INACTIVE_ARCHIVE, getColombiaDateStr } from './normalize';
import { sendReminderEmail } from './mailer';
import { sendPushToUser } from './push';
import { getInactivityCutoffIso } from './queries';

export type ReminderSlot = ReminderSlotValue;

export interface ReminderUserSummary {
  slug: string;
  shortName: string;
  pendingCount: number;
  freshCount: number;
  expiringSoonCount: number;
  activeDevices: number;
  pushSent: number;
  pushFailed: number;
  emailFallbackSent: boolean;
  skipped: boolean;
}

export interface RunRemindersResult {
  dateStr: string;
  slot: ReminderSlotValue;
  processedUsers: number;
  totalPushSent: number;
  totalEmailFallbackSent: number;
  users: ReminderUserSummary[];
}

export async function runApplyReminders(params: {
  slot: ReminderSlotValue;
  executionId?: string;
  targetSlug?: string;
  sendEmailFallback?: boolean;
}): Promise<RunRemindersResult> {
  const db = getDb();
  const todayIso = getColombiaDateStr();
  const cutoffIso = getInactivityCutoffIso(DAYS_INACTIVE_ARCHIVE);
  const appUrl = String(
    process.env.NEXT_PUBLIC_APP_URL || 'https://jobpulse-blond.vercel.app'
  ).trim();

  const userConds = [eq(users.isActive, true)];
  if (params.targetSlug) {
    userConds.push(eq(users.slug, params.targetSlug.trim().toLowerCase()));
  }

  const activeUsers = await db
    .select()
    .from(users)
    .where(and(...userConds));

  const pendingRows = await db
    .select({
      userId: vacancies.userId,
      batchDate: vacancies.batchDate,
    })
    .from(vacancies)
    .where(
      and(
        eq(vacancies.tier, VacancyTier.Top),
        gte(vacancies.batchDate, cutoffIso),
        sql`(lower(trim(${vacancies.status})) = 'pendiente' or trim(${vacancies.status}) = '')`
      )
    );

  const byUser = classifyPendingVacancies(
    pendingRows,
    todayIso,
    DAYS_INACTIVE_ARCHIVE
  );

  const summaries: ReminderUserSummary[] = [];
  let totalPushSent = 0;
  let totalEmailFallbackSent = 0;

  for (const u of activeUsers) {
    const stats = byUser.get(u.id);
    if (!stats || stats.pendingCount === 0) continue;

    const { title, body } = buildReminderMessage(stats);
    const dedupeKey = buildReminderDedupeKey({
      slot: params.slot,
      userId: u.id,
      todayIso,
      executionId: params.executionId,
    });
    const kind = mapReminderSlotToNotificationKind(params.slot);

    const pushRes = await sendPushToUser(
      u.id,
      {
        title,
        body,
        url: '/?filter=pendiente',
        tag: `jobpulse-reminder-${todayIso}-${params.slot}`,
      },
      { kind, dedupeKey }
    );

    totalPushSent += pushRes.sent;

    let emailFallbackSent = false;
    if (params.sendEmailFallback && pushRes.sent === 0 && !pushRes.skipped) {
      try {
        emailFallbackSent = await sendReminderEmail({
          to: u.email,
          shortName: u.shortName,
          title,
          body,
          appUrl,
          pendingCount: stats.pendingCount,
        });
        if (emailFallbackSent) totalEmailFallbackSent += 1;
      } catch {
        emailFallbackSent = false;
      }
    }

    summaries.push({
      slug: u.slug,
      shortName: u.shortName,
      pendingCount: stats.pendingCount,
      freshCount: stats.freshCount,
      expiringSoonCount: stats.expiringSoonCount,
      activeDevices: pushRes.activeSubscriptions,
      pushSent: pushRes.sent,
      pushFailed: pushRes.failed,
      emailFallbackSent,
      skipped: pushRes.skipped,
    });
  }

  return {
    dateStr: todayIso,
    slot: params.slot,
    processedUsers: summaries.length,
    totalPushSent,
    totalEmailFallbackSent,
    users: summaries,
  };
}
