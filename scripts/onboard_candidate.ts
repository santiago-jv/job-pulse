import { eq } from 'drizzle-orm';
import { getDb, passwordTokens, users } from '../src/db';
import { parseUserRole, resolvePasswordTokenPurpose } from '../src/domain/enums';
import { generateOpaqueToken, sha256Hex } from '../src/lib/auth';
import { sendPasswordSetupEmail } from '../src/lib/mailer';

function parseArgs(argv: string[]) {
  const args: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[a.slice(2)] = next;
        i++;
      } else {
        args[a.slice(2)] = true;
      }
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const slug = String(args.slug || '').trim().toLowerCase();
  const fullName = String(args['full-name'] || '').trim();
  const shortName = String(args['short-name'] || '').trim();
  const email = String(args.email || '').trim().toLowerCase();
  const profileTitle = String(args['profile-title'] || '').trim();
  const role = parseUserRole(args.role ? String(args.role) : undefined);
  const sendEmail = Boolean(args['send-email']);

  if (!slug || !fullName || !shortName || !email) {
    throw new Error(
      'Uso: npx dotenv -e .env.local -- npx tsx scripts/onboard_candidate.ts --slug <slug> --full-name "<nombre>" --short-name "<corto>" --email "<email>" [--profile-title "<titulo>"] [--send-email]'
    );
  }

  const db = getDb();

  const [byEmail] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (byEmail && byEmail.slug !== slug) {
    throw new Error(
      `El correo '${email}' ya está registrado en JobPulse bajo otro slug ('${byEmail.slug}').`
    );
  }

  const [existing] = await db.select().from(users).where(eq(users.slug, slug)).limit(1);

  let user = existing;
  if (!user) {
    const [inserted] = await db
      .insert(users)
      .values({
        slug,
        fullName,
        shortName,
        email,
        profileTitle,
        role,
        isActive: true,
      })
      .returning();
    user = inserted;
  } else {
    const [updated] = await db
      .update(users)
      .set({
        fullName,
        shortName,
        email,
        profileTitle: profileTitle || user.profileTitle,
        role,
        isActive: true,
      })
      .where(eq(users.id, user.id))
      .returning();
    user = updated;
  }

  const rawToken = generateOpaqueToken(32);
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const purpose = resolvePasswordTokenPurpose(Boolean(user.passwordHash));

  await db.insert(passwordTokens).values({
    userId: user.id,
    tokenHash: sha256Hex(rawToken),
    purpose,
    expiresAt,
  });

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL || 'https://jobpulse-blond.vercel.app'
  ).replace(/\/+$/, '');
  const activationUrl = `${appUrl}/activar?token=${encodeURIComponent(rawToken)}`;

  let emailSent = false;
  if (sendEmail) {
    emailSent = await sendPasswordSetupEmail({
      to: user.email,
      shortName: user.shortName,
      activationUrl,
      purpose,
    });
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        userId: user.id,
        slug: user.slug,
        fullName: user.fullName,
        shortName: user.shortName,
        email: user.email,
        purpose,
        emailSent,
        activationUrl,
      },
      null,
      2
    )
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error en onboard_candidate:', err.message);
    process.exit(1);
  });
