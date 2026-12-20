import { NextResponse } from 'next/server';
import {
  attachSessionCookies,
  authenticateFromCookies,
  sanitizeUser,
  signAccessJwt,
} from '@/lib/auth';

export async function POST() {
  const auth = await authenticateFromCookies();
  if (!auth) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const tokens = auth.refreshedTokens ?? {
    accessToken: await signAccessJwt(auth.user),
  };

  const res = NextResponse.json({
    authenticated: true,
    user: sanitizeUser(auth.user),
  });
  attachSessionCookies(res, tokens);
  return res;
}
