import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, pushSubscriptions } from '@/db';
import { attachSessionCookies, authenticateFromCookies } from '@/lib/auth';
import { getPublicVapidKey, isPushConfigured } from '@/lib/push';

export async function GET() {
  const auth = await authenticateFromCookies();
  if (!auth) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const db = getDb();
  const subs = await db
    .select({
      id: pushSubscriptions.id,
      endpoint: pushSubscriptions.endpoint,
      userAgent: pushSubscriptions.userAgent,
      lastSuccessAt: pushSubscriptions.lastSuccessAt,
    })
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.userId, auth.user.id),
        eq(pushSubscriptions.isActive, true)
      )
    );

  const res = NextResponse.json({
    configured: isPushConfigured(),
    publicKey: getPublicVapidKey(),
    subscribedCount: subs.length,
    endpoints: subs.map((s) => s.endpoint),
  });

  if (auth.refreshedTokens) {
    attachSessionCookies(res, auth.refreshedTokens);
  }
  return res;
}

export async function POST(req: NextRequest) {
  const auth = await authenticateFromCookies();
  if (!auth) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  let body: {
    endpoint?: string;
    keys?: { p256dh?: string; auth?: string };
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const endpoint = String(body.endpoint || '').trim();
  const p256dh = String(body.keys?.p256dh || '').trim();
  const authKey = String(body.keys?.auth || '').trim();

  if (!endpoint || !p256dh || !authKey) {
    return NextResponse.json(
      { error: 'Suscripción push incompleta (endpoint y keys requeridos)' },
      { status: 400 }
    );
  }

  const userAgent = String(req.headers.get('user-agent') || '').slice(0, 250);
  const db = getDb();
  const now = new Date();

  await db
    .insert(pushSubscriptions)
    .values({
      userId: auth.user.id,
      endpoint,
      p256dh,
      auth: authKey,
      userAgent,
      isActive: true,
      lastError: '',
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: {
        userId: auth.user.id,
        p256dh,
        auth: authKey,
        userAgent,
        isActive: true,
        lastError: '',
        updatedAt: now,
      },
    });

  const subs = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.userId, auth.user.id),
        eq(pushSubscriptions.isActive, true)
      )
    );

  const res = NextResponse.json({
    ok: true,
    subscribedCount: subs.length,
  });

  if (auth.refreshedTokens) {
    attachSessionCookies(res, auth.refreshedTokens);
  }
  return res;
}

export async function DELETE(req: NextRequest) {
  const auth = await authenticateFromCookies();
  if (!auth) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  let endpoint = '';
  try {
    const body = (await req.json()) as { endpoint?: string };
    endpoint = String(body?.endpoint || '').trim();
  } catch {}

  const db = getDb();
  if (endpoint) {
    await db
      .delete(pushSubscriptions)
      .where(
        and(
          eq(pushSubscriptions.userId, auth.user.id),
          eq(pushSubscriptions.endpoint, endpoint)
        )
      );
  } else {
    await db
      .delete(pushSubscriptions)
      .where(eq(pushSubscriptions.userId, auth.user.id));
  }

  const remaining = await db
    .select({ id: pushSubscriptions.id })
    .from(pushSubscriptions)
    .where(
      and(
        eq(pushSubscriptions.userId, auth.user.id),
        eq(pushSubscriptions.isActive, true)
      )
    );

  const res = NextResponse.json({
    ok: true,
    subscribedCount: remaining.length,
  });

  if (auth.refreshedTokens) {
    attachSessionCookies(res, auth.refreshedTokens);
  }
  return res;
}
