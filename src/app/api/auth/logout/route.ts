import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, refreshTokens } from '@/db';
import {
  clearSessionCookies,
  REFRESH_COOKIE_NAME,
  sha256Hex,
} from '@/lib/auth';

export async function POST() {
  const cookieStore = await cookies();
  const refreshCookie = cookieStore.get(REFRESH_COOKIE_NAME)?.value;

  if (refreshCookie) {
    const db = getDb();
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.tokenHash, sha256Hex(refreshCookie)));
  }

  const res = NextResponse.json({ ok: true });
  clearSessionCookies(res);
  return res;
}
