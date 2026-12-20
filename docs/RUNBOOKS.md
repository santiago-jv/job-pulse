# JobPulse Operational Runbooks (`docs/RUNBOOKS.md`)

## 1. Local Development Setup

```bash
npm install
cp .env.example .env.local   # fill in real values (never commit .env.local)
npm run dev                  # starts Next.js Turbopack at http://localhost:3000
```

Required environment variables:
- `DATABASE_URL` — Neon PostgreSQL connection string
- `AUTH_SECRET` — JWT signing secret (≥ 16 chars)
- `JOBPULSE_API_KEY` — shared key for `/api/skill/*` endpoints
- `NEXT_PUBLIC_APP_URL` — `https://jobpulse-blond.vercel.app` (or `http://localhost:3000` locally)
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- `GMAIL_USER`, `GMAIL_APP_PASSWORD`

## 2. Database Schema & Drizzle Studio

```bash
npm run db:push    # push src/db/schema.ts changes to Neon DB
npm run db:studio  # open Drizzle Studio web UI
```

Always check that new columns have safe defaults so existing rows remain valid without downtime.

## 3. Onboarding a New Candidate

```bash
npx dotenv -e .env.local -- npx tsx scripts/onboard_candidate.ts \
  --slug <unique_slug> \
  --full-name "<Full Name>" \
  --short-name "<Short Name>" \
  --email "<email@example.com>" \
  --profile-title "<Profile Title>" \
  --send-email
```

Note: The script is idempotent per `slug` and rejects duplicate emails attached to a different slug.

## 4. Web Push Notifications (VAPID)

- Keys are configured in `.env.local` and in Vercel env vars (`production`, `preview`, `development`).
- `src/lib/push.ts` uses `import * as webpush from 'web-push'` (avoid default import warnings in Next.js).
- Subscriptions returning HTTP `404` or `410` from push providers are automatically deleted from `push_subscriptions`.
- Delivery attempts are deduplicated via `notification_logs.dedupe_key`.
- Candidates can test their subscription via `POST /api/push/test` (bell button inside `VacancyDashboard`).

## 5. Scheduled & Manual Apply Reminders

- `vercel.json` defines two Vercel Schedules (`America/Bogota`):
  - `daily-apply-reminders-morning`: `0 10 * * *`
  - `daily-apply-reminders-evening`: `0 18 * * *`
- Handler: `src/app/api/schedules/reminders/route.ts` (`@vercel/schedules`).
- Manual trigger (admin session or `x-api-key`):
  ```bash
  curl -X POST https://jobpulse-blond.vercel.app/api/admin/reminders \
    -H "x-api-key: $JOBPULSE_API_KEY" \
    -H "Content-Type: application/json" \
    -d '{"slug": "<optional_slug>", "sendEmailFallback": false}'
  ```

## 6. Verification & Production Deployment

```bash
npm run typecheck
npm test
npm run build
vercel --prod
```

Post-deploy checks:
1. Open `https://jobpulse-blond.vercel.app/login` (HTTP 200).
2. Run `node ~/.gemini/antigravity/skills/busqueda-empleo-general/scripts/check_health.mjs` and confirm JobPulse API shows all active candidates.
3. Inspect Vercel runtime logs if any endpoint returns `5xx` or push delivery fails.
