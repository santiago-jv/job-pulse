import * as webpush from 'web-push';
import { and, eq, inArray } from 'drizzle-orm';
import { getDb, notificationLogs, pushSubscriptions } from '@/db';
import { NotificationKind, type NotificationKindValue } from '@/domain/enums';

let vapidConfigured = false;

export function getPublicVapidKey(): string {
  return String(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '').trim();
}

export function isPushConfigured(): boolean {
  return Boolean(
    getPublicVapidKey() &&
      String(process.env.VAPID_PRIVATE_KEY || '').trim()
  );
}

function ensureVapid(): boolean {
  if (vapidConfigured) return true;
  const publicKey = getPublicVapidKey();
  const privateKey = String(process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(
    process.env.VAPID_SUBJECT || 'mailto:santiagojv.work@gmail.com'
  ).trim();

  if (!publicKey || !privateKey) return false;
  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface SendPushResult {
  configured: boolean;
  skipped: boolean;
  activeSubscriptions: number;
  sent: number;
  failed: number;
}

export async function sendPushToUser(
  userId: number,
  payload: PushPayload,
  logMeta?: { kind: NotificationKindValue; dedupeKey: string }
): Promise<SendPushResult> {
  if (!ensureVapid()) {
    return {
      configured: false,
      skipped: true,
      activeSubscriptions: 0,
      sent: 0,
      failed: 0,
    };
  }

  const db = getDb();

  if (logMeta?.dedupeKey) {
    const existing = await db
      .select({ id: notificationLogs.id })
      .from(notificationLogs)
      .where(eq(notificationLogs.dedupeKey, logMeta.dedupeKey))
      .limit(1);
    if (existing.length > 0) {
      return {
        configured: true,
        skipped: true,
        activeSubscriptions: 0,
        sent: 0,
        failed: 0,
      };
    }
  }

  const subs = await db
    .select()
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.userId, userId),
        eq(pushSubscriptions.isActive, true)
      )
    );

  if (subs.length === 0) {
    return {
      configured: true,
      skipped: false,
      activeSubscriptions: 0,
      sent: 0,
      failed: 0,
    };
  }

  const message = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url || '/?filter=pendiente',
    tag: payload.tag || 'jobpulse-alert',
    icon: payload.icon || '/icon-192.png',
    badge: payload.badge || '/icon-192.png',
  });

  let sent = 0;
  let failed = 0;
  const expiredIds: number[] = [];
  const successIds: number[] = [];

  await Promise.all(
    subs.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          },
          message,
          { TTL: 86400, urgency: 'high' }
        );
        sent += 1;
        successIds.push(sub.id);
      } catch (err: unknown) {
        failed += 1;
        const statusCode =
          typeof err === 'object' && err !== null && 'statusCode' in err
            ? Number((err as { statusCode?: number }).statusCode)
            : 0;
        const msg = err instanceof Error ? err.message : String(err);

        if (statusCode === 404 || statusCode === 410) {
          expiredIds.push(sub.id);
        } else {
          await db
            .update(pushSubscriptions)
            .set({ lastError: msg.slice(0, 240), updatedAt: new Date() })
            .where(eq(pushSubscriptions.id, sub.id));
        }
      }
    })
  );

  if (expiredIds.length > 0) {
    await db
      .delete(pushSubscriptions)
      .where(inArray(pushSubscriptions.id, expiredIds));
  }

  if (successIds.length > 0) {
    await db
      .update(pushSubscriptions)
      .set({ lastSuccessAt: new Date(), lastError: '', updatedAt: new Date() })
      .where(inArray(pushSubscriptions.id, successIds));
  }

  if (logMeta?.dedupeKey && (sent > 0 || failed > 0)) {
    await db
      .insert(notificationLogs)
      .values({
        userId,
        kind: logMeta.kind,
        dedupeKey: logMeta.dedupeKey,
        title: payload.title,
        body: payload.body,
        targetUrl: payload.url || '/?filter=pendiente',
        sentCount: sent,
        failedCount: failed,
      })
      .onConflictDoNothing({ target: notificationLogs.dedupeKey });
  }

  return {
    configured: true,
    skipped: false,
    activeSubscriptions: subs.length,
    sent,
    failed,
  };
}

export async function sendNewVacanciesPush(params: {
  userId: number;
  shortName: string;
  dateStr: string;
  insertedTopVacancies: Array<{ company: string; title: string }>;
}): Promise<SendPushResult> {
  const count = params.insertedTopVacancies.length;
  if (count === 0) {
    return {
      configured: isPushConfigured(),
      skipped: true,
      activeSubscriptions: 0,
      sent: 0,
      failed: 0,
    };
  }

  const highlights = params.insertedTopVacancies
    .slice(0, 2)
    .map((v) => `${v.title} (${v.company})`)
    .join(' · ');
  const extra = count > 2 ? ` y ${count - 2} más` : '';

  const title =
    count === 1
      ? `1 nueva vacante lista, ${params.shortName}`
      : `${count} nuevas vacantes listas, ${params.shortName}`;
  const body = `${highlights}${extra}. Entra a JobPulse para verlas junto con tus Hojas de Vida ATS.`;

  return sendPushToUser(
    params.userId,
    {
      title,
      body,
      url: '/?filter=pendiente',
      tag: `jobpulse-new-${params.dateStr}`,
    },
    {
      kind: NotificationKind.NewVacancies,
      dedupeKey: `new_vacancies:${params.userId}:${params.dateStr}:${count}`,
    }
  );
}
