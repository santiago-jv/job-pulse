import { NextRequest, NextResponse } from 'next/server';
import { requireSkillApiKey } from '@/lib/http';
import { runHistoryRetentionCleanup } from '@/lib/retention';

export async function POST(req: NextRequest) {
  const apiKeyError = requireSkillApiKey(req);
  if (apiKeyError) return apiKeyError;

  let body: {
    retentionDays?: number;
    docsRetentionDays?: number;
    dryRun?: boolean;
  } = {};

  try {
    const rawText = await req.text();
    if (rawText.trim()) {
      body = JSON.parse(rawText);
    }
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const result = await runHistoryRetentionCleanup({
    retentionDays: body.retentionDays,
    docsRetentionDays: body.docsRetentionDays,
    dryRun: body.dryRun,
  });

  return NextResponse.json({
    ok: true,
    ...result,
  });
}
