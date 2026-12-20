import { NextRequest, NextResponse } from 'next/server';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { getDb, passwordTokens, users } from '@/db';
import { sha256Hex } from '@/lib/auth';

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token')?.trim();
  if (!token) {
    return NextResponse.json({ valid: false, error: 'Token faltante' }, { status: 400 });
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
      { valid: false, error: 'Este enlace ya fue usado o expiró.' },
      { status: 404 }
    );
  }

  const { pt, user } = rows[0];
  return NextResponse.json({
    valid: true,
    purpose: pt.purpose,
    email: user.email,
    fullName: user.fullName,
    shortName: user.shortName,
    profileTitle: user.profileTitle,
  });
}
