import { NextRequest, NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, users } from '@/db';
import {
  attachSessionCookies,
  createSessionForUser,
  sanitizeUser,
  verifyPassword,
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  let body: { email?: string; password?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!email || !password) {
    return NextResponse.json(
      { error: 'Ingresa tu correo y contraseña.' },
      { status: 400 }
    );
  }

  const db = getDb();
  const [user] = await db
    .select()
    .from(users)
    .where(and(eq(users.email, email), eq(users.isActive, true)))
    .limit(1);

  if (!user) {
    return NextResponse.json(
      { error: 'Correo o contraseña incorrectos.' },
      { status: 401 }
    );
  }

  if (!user.passwordHash) {
    return NextResponse.json(
      {
        error:
          'Tu cuenta aún no tiene contraseña. Usa "¿Olvidaste tu contraseña o no tienes tu enlace?" para recibir uno.',
      },
      { status: 403 }
    );
  }

  if (!verifyPassword(password, user.passwordHash)) {
    return NextResponse.json(
      { error: 'Correo o contraseña incorrectos.' },
      { status: 401 }
    );
  }

  const session = await createSessionForUser(
    user,
    req.headers.get('user-agent') || ''
  );

  const res = NextResponse.json({
    ok: true,
    user: sanitizeUser(user),
  });
  attachSessionCookies(res, session);
  return res;
}
