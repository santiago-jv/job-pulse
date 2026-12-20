import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, passwordTokens, users } from '@/db';
import { resolvePasswordTokenPurpose } from '@/domain/enums';
import { generateOpaqueToken, sha256Hex } from '@/lib/auth';
import { jsonWithRefreshedSession, requireAdminUser } from '@/lib/http';
import { sendPasswordSetupEmail } from '@/lib/mailer';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { auth, errorResponse } = await requireAdminUser();
  if (errorResponse) return errorResponse;

  const { slug } = await context.params;
  let body: { sendEmail?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const db = getDb();
  const [candidate] = await db
    .select()
    .from(users)
    .where(eq(users.slug, slug))
    .limit(1);

  if (!candidate) {
    return NextResponse.json({ error: 'Candidato no encontrado' }, { status: 404 });
  }

  const rawToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  const purpose = resolvePasswordTokenPurpose(Boolean(candidate.passwordHash));

  await db.insert(passwordTokens).values({
    userId: candidate.id,
    tokenHash: sha256Hex(rawToken),
    purpose,
    expiresAt,
  });

  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const activationUrl = `${origin.replace(/\/+$/, '')}/activar?token=${encodeURIComponent(rawToken)}`;

  let emailSent = false;
  if (body.sendEmail) {
    emailSent = await sendPasswordSetupEmail({
      to: candidate.email,
      shortName: candidate.shortName,
      activationUrl,
      purpose,
    });
  }

  return jsonWithRefreshedSession(
    {
      ok: true,
      slug: candidate.slug,
      email: candidate.email,
      purpose,
      activationUrl,
      emailSent,
    },
    auth.refreshedTokens
  );
}
