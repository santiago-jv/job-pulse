import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { type NextResponse } from 'next/server';
import { SignJWT, jwtVerify } from 'jose';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { getDb, refreshTokens, users, type User } from '@/db';
import { parseUserRole, type UserRoleValue } from '@/domain/enums';

export const ACCESS_COOKIE_NAME = 'jp_access';
export const REFRESH_COOKIE_NAME = 'jp_refresh';
export const ACCESS_TTL_SECONDS = 60 * 60; // 1 hour
export const REFRESH_TTL_SECONDS = 365 * 24 * 60 * 60; // 365 days

function getJwtSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('AUTH_SECRET is missing or too short');
  }
  return new TextEncoder().encode(secret);
}

export function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, hexKey] = storedHash.split(':');
  if (!salt || !hexKey) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(hexKey, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function verifySkillApiKey(providedKey: string | null): boolean {
  const expected = process.env.JOBPULSE_API_KEY;
  if (!expected || !providedKey) return false;
  const a = Buffer.from(providedKey);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export interface AccessTokenPayload {
  sub: string;
  slug: string;
  role: UserRoleValue;
  email: string;
  shortName: string;
}

export async function signAccessJwt(user: User): Promise<string> {
  return new SignJWT({
    slug: user.slug,
    role: user.role,
    email: user.email,
    shortName: user.shortName,
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(getJwtSecret());
}

export async function verifyAccessJwt(token: string): Promise<AccessTokenPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.slug) return null;
    return {
      sub: String(payload.sub),
      slug: String(payload.slug),
      role: parseUserRole(payload.role ? String(payload.role) : undefined),
      email: String(payload.email || ''),
      shortName: String(payload.shortName || ''),
    };
  } catch {
    return null;
  }
}

export async function createSessionForUser(
  user: User,
  userAgent = ''
): Promise<{ accessToken: string; refreshToken: string }> {
  const db = getDb();
  const accessToken = await signAccessJwt(user);
  const refreshToken = generateOpaqueToken(36);
  const tokenHash = sha256Hex(refreshToken);
  const expiresAt = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);

  await db.insert(refreshTokens).values({
    userId: user.id,
    tokenHash,
    userAgent: userAgent.slice(0, 250),
    expiresAt,
  });

  await db
    .update(users)
    .set({ lastSeenAt: new Date() })
    .where(eq(users.id, user.id));

  return { accessToken, refreshToken };
}

export function attachSessionCookies(
  res: NextResponse,
  tokens: { accessToken: string; refreshToken?: string }
): void {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookies.set(ACCESS_COOKIE_NAME, tokens.accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: ACCESS_TTL_SECONDS,
  });
  if (tokens.refreshToken) {
    res.cookies.set(REFRESH_COOKIE_NAME, tokens.refreshToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: REFRESH_TTL_SECONDS,
    });
  }
}

export function clearSessionCookies(res: NextResponse): void {
  res.cookies.set(ACCESS_COOKIE_NAME, '', { path: '/', maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE_NAME, '', { path: '/', maxAge: 0 });
}

export interface AuthResult {
  user: User;
  refreshedTokens?: { accessToken: string; refreshToken?: string };
}

/**
 * Authenticates from jp_access JWT or seamlessly auto-refreshes from jp_refresh cookie
 * (sliding 365-day expiration so candidates are never forced to log in again).
 */
export async function authenticateFromCookies(): Promise<AuthResult | null> {
  const cookieStore = await cookies();
  const accessCookie = cookieStore.get(ACCESS_COOKIE_NAME)?.value;
  const refreshCookie = cookieStore.get(REFRESH_COOKIE_NAME)?.value;
  const db = getDb();

  if (accessCookie) {
    const payload = await verifyAccessJwt(accessCookie);
    if (payload) {
      const userId = Number(payload.sub);
      const [user] = await db
        .select()
        .from(users)
        .where(and(eq(users.id, userId), eq(users.isActive, true)))
        .limit(1);
      if (user) {
        return { user };
      }
    }
  }

  if (!refreshCookie) return null;

  const refreshHash = sha256Hex(refreshCookie);
  const now = new Date();
  const rows = await db
    .select({
      rt: refreshTokens,
      user: users,
    })
    .from(refreshTokens)
    .innerJoin(users, eq(refreshTokens.userId, users.id))
    .where(
      and(
        eq(refreshTokens.tokenHash, refreshHash),
        isNull(refreshTokens.revokedAt),
        gt(refreshTokens.expiresAt, now),
        eq(users.isActive, true)
      )
    )
    .limit(1);

  if (rows.length === 0) return null;

  const { rt, user } = rows[0];
  const newExpires = new Date(Date.now() + REFRESH_TTL_SECONDS * 1000);
  await db
    .update(refreshTokens)
    .set({ lastUsedAt: now, expiresAt: newExpires })
    .where(eq(refreshTokens.id, rt.id));

  await db.update(users).set({ lastSeenAt: now }).where(eq(users.id, user.id));

  const newAccessToken = await signAccessJwt(user);
  return {
    user,
    refreshedTokens: {
      accessToken: newAccessToken,
      refreshToken: refreshCookie,
    },
  };
}

export function sanitizeUser(user: User) {
  return {
    id: user.id,
    slug: user.slug,
    fullName: user.fullName,
    shortName: user.shortName,
    email: user.email,
    profileTitle: user.profileTitle,
    role: user.role,
    activatedAt: user.activatedAt,
    lastSeenAt: user.lastSeenAt,
  };
}
