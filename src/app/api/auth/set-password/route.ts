import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { getDb, passwordTokens, users } from '@/db';
import {
  attachSessionCookies,
  createSessionForUser,
  hashPassword,
  sanitizeUser,
  sha256Hex,
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  let body: { token?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const token = String(body.token || '').trim();
  const password = String(body.password || '');

  if (!token) {
    return NextResponse.json({ error: 'Token requerido' }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json(
      { error: 'La contraseña debe tener al menos 6 caracteres.' },
      { status: 400 }
    );
  }

  const db = getDb();
  const tokenHash = sha256Hex(token);
  const now = new Date();

  const rows = await db
    .select({
      pt: passwordTokens,
      user: users,
    })
    .from(passwordTokens)
    .innerJoin(users, eq(passwordTokens.userId, users.id))
    .where(
      and(
        eq(passwordTokens.tokenHash, tokenHash),
        isNull(passwordTokens.usedAt),
        gt(passwordTokens.expiresAt, now),
        eq(users.isActive, true)
      )
    )
    .limit(1);

  if (rows.length === 0) {
    return NextResponse.json(
      { error: 'El enlace es inválido, ya fue usado o expiró.' },
      { status: 400 }
    );
  }

  const { pt, user } = rows[0];
  const passwordHash = hashPassword(password);

  const [updatedUser] = await db
    .update(users)
    .set({
      passwordHash,
      activatedAt: user.activatedAt ?? now,
      lastSeenAt: now,
    })
    .where(eq(users.id, user.id))
    .returning();

  await db
    .update(passwordTokens)
    .set({ usedAt: now })
    .where(eq(passwordTokens.id, pt.id));

  const session = await createSessionForUser(
    updatedUser,
    req.headers.get('user-agent') || ''
  );

  const res = NextResponse.json({
    ok: true,
    user: sanitizeUser(updatedUser),
  });
  attachSessionCookies(res, session);
  return res;
}
