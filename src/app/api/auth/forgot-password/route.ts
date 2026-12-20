import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, passwordTokens, users } from '@/db';
import { resolvePasswordTokenPurpose } from '@/domain/enums';
import { generateOpaqueToken, sha256Hex } from '@/lib/auth';
import { sendPasswordSetupEmail } from '@/lib/mailer';

export async function POST(req: NextRequest) {
  let body: { email?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const email = String(body.email || '').trim().toLowerCase();
  if (!email) {
    return NextResponse.json(
      { error: 'Ingresa tu correo registrado.' },
      { status: 400 }
    );
  }

  const db = getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, email), eq(users.isActive, true)))
    .limit(1);

  if (user) {
    const rawToken = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const purpose = resolvePasswordTokenPurpose(Boolean(user.passwordHash));
    await db.insert(passwordTokens).values({
      userId: user.id,
      tokenHash: sha256Hex(rawToken),
      purpose,
      expiresAt,
    });

    const origin =
      process.env.NEXT_PUBLIC_APP_URL ||
      req.nextUrl.origin;
    const activationUrl = `${origin.replace(/\/+$/, '')}/activar?token=${encodeURIComponent(rawToken)}`;

    await sendPasswordSetupEmail({
      to: user.email,
      shortName: user.shortName,
      activationUrl,
      purpose,
    }).catch(() => {});
  }

  return NextResponse.json({
    ok: true,
    message:
      'Si tu correo está registrado, te enviamos un enlace para crear o restablecer tu contraseña.',
  });
}
