import { NextResponse } from 'next/server';
import {
  attachSessionCookies,
  authenticateFromCookies,
  sanitizeUser,
} from '@/lib/auth';

export async function GET() {
  const auth = await authenticateFromCookies();
  if (!auth) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const res = NextResponse.json({
    authenticated: true,
    user: sanitizeUser(auth.user),
  });
  if (auth.refreshedTokens) {
    attachSessionCookies(res, auth.refreshedTokens);
  }
  return res;
}
