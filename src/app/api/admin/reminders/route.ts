import { NextRequest } from 'next/server';
import { ReminderSlot } from '@/domain/enums';
import { verifySkillApiKey } from '@/lib/auth';
import {
  jsonWithRefreshedSession,
  requireAdminUser,
  type RefreshedTokens,
} from '@/lib/http';
import { runApplyReminders } from '@/lib/reminders';

export async function POST(req: NextRequest) {
  const isSkillAuthorized = verifySkillApiKey(req.headers.get('x-api-key'));
  let refreshedTokens: RefreshedTokens;

  if (!isSkillAuthorized) {
    const { auth, errorResponse } = await requireAdminUser();
    if (errorResponse) return errorResponse;
    refreshedTokens = auth.refreshedTokens;
  }

  let body: { slug?: string; sendEmailFallback?: boolean } = {};
  try {
    body = await req.json();
  } catch {}

  const result = await runApplyReminders({
    slot: ReminderSlot.Manual,
    targetSlug: body.slug ? String(body.slug).trim().toLowerCase() : undefined,
    sendEmailFallback: Boolean(body.sendEmailFallback),
  });

  return jsonWithRefreshedSession(
    {
      ok: true,
      ...result,
    },
    refreshedTokens
  );
}
