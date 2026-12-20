import { NextRequest, NextResponse } from 'next/server';
import { requireSkillApiKey } from '@/lib/http';
import { getAllCandidatesMetricsSql } from '@/lib/queries';

export async function GET(req: NextRequest) {
  const apiKeyError = requireSkillApiKey(req);
  if (apiKeyError) return apiKeyError;

  const metrics = await getAllCandidatesMetricsSql();
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin).replace(/\/+$/, '');

  return NextResponse.json({
    ok: true,
    appUrl,
    totalCandidates: metrics.length,
    metrics,
  });
}
