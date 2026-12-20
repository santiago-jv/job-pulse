import { NextRequest, NextResponse } from 'next/server';
import { isAdminRole } from '@/domain/enums';
import {
  attachSessionCookies,
  authenticateFromCookies,
  verifySkillApiKey,
  type AuthResult,
} from './auth';

export type RefreshedTokens = AuthResult['refreshedTokens'];

export function parsePositiveIntId(raw: string): number | null {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) return null;
  return value;
}

export function jsonWithRefreshedSession<T>(
  data: T,
  refreshedTokens?: RefreshedTokens,
  init?: ResponseInit
): NextResponse<T> {
  const res = NextResponse.json(data, init);
  if (refreshedTokens) {
    attachSessionCookies(res, refreshedTokens);
  }
  return res;
}

export async function requireAuthenticatedUser(): Promise<
  { auth: AuthResult; errorResponse?: never } | { auth?: never; errorResponse: NextResponse }
> {
  const auth = await authenticateFromCookies();
  if (!auth) {
    return {
      errorResponse: NextResponse.json({ error: 'No autenticado' }, { status: 401 }),
    };
  }
  return { auth };
}

export async function requireAdminUser(): Promise<
  { auth: AuthResult; errorResponse?: never } | { auth?: never; errorResponse: NextResponse }
> {
  const result = await requireAuthenticatedUser();
  if (result.errorResponse) return result;
  if (!isAdminRole(result.auth.user.role)) {
    return {
      errorResponse: NextResponse.json({ error: 'Solo administrador' }, { status: 403 }),
    };
  }
  return result;
}

export function requireSkillApiKey(req: NextRequest): NextResponse | null {
  if (!verifySkillApiKey(req.headers.get('x-api-key'))) {
    return NextResponse.json({ error: 'API key inválida' }, { status: 401 });
  }
  return null;
}

export function canAccessUserResource(
  actor: { id: number; role: string },
  ownerUserId: number
): boolean {
  return actor.id === ownerUserId || isAdminRole(actor.role);
}
