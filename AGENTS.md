# JobPulse Web App & API (`jobpulse`)

> Canonical AI-agent handbook for Antigravity / Gemini and Codex.
> All code, comments, identifiers, commits, and docs are strictly **English**. All user-facing UI strings, emails, and push notifications are strictly **Spanish**.

## 1. Purpose & Production Topology

JobPulse is the full-stack Next.js 15 App Router PWA that powers daily job-search tracking, candidate feedback, mentor analytics, Web Push notifications, and automated apply reminders for the `busqueda-empleo-*` skill suite.

- **Production URL**: `https://jobpulse-blond.vercel.app` (deployed via Vercel).
- **Database**: Neon Serverless PostgreSQL accessed through Drizzle ORM (`@neondatabase/serverless` + `drizzle-orm/neon-http`).
- **Authentication**:
  - **Candidates / Admin**: `jp_access` (HS256 JWT, 1h TTL) + `jp_refresh` (opaque sliding 365-day token stored hashed via SHA-256 in `refresh_tokens`). Passwords hashed with `crypto.scryptSync` and verified via `crypto.timingSafeEqual`.
  - **Skill Ingestion / Metrics API**: `x-api-key` header matched via `crypto.timingSafeEqual` against `JOBPULSE_API_KEY`.
- **Notifications**:
  - **Web Push (VAPID)**: `web-push` via `src/lib/push.ts`, Service Worker `public/sw.js` (`push` + `notificationclick`). Auto-triggered on `/api/skill/ingest` whenever new `top` vacancies are inserted.
  - **Scheduled Reminders**: Vercel Schedules (`vercel.json`) triggering `/api/schedules/reminders` daily at `10:00` and `18:00` (`America/Bogota`).
  - **Email (SMTP)**: Gmail SMTP via `nodemailer` (`src/lib/mailer.ts`) for activation/reset links and optional reminder fallbacks.

## 2. Clean Architecture & Directory Map

```text
jobpulse/
├── src/
│   ├── domain/                       # PURE domain layer (ZERO DB/framework imports)
│   │   ├── enums.ts                  # SINGLE SOURCE OF TRUTH: typed domain enums & parsers
│   │   ├── scoring.ts                # Adoption rate & ranking score formulas
│   │   ├── vacancy-rules.ts          # Status transitions, click auto-mark, applied-status check
│   │   ├── ingest-rules.ts           # Batch dedupe & active searchAudit portal counting
│   │   ├── reminder-rules.ts         # Pending classification, Spanish copy, dedupe keys
│   │   └── index.ts                  # Barrel re-exports
│   ├── db/
│   │   ├── schema.ts                 # Drizzle PostgreSQL tables (users, password_tokens, refresh_tokens, vacancies, explored_vacancies, search_runs, push_subscriptions, notification_logs)
│   │   └── index.ts                  # Lazy singleton Neon DB client (getDb())
│   ├── lib/
│   │   ├── auth.ts                   # scrypt, SHA-256, HS256 JWT, cookie session auto-refresh
│   │   ├── http.ts                   # Shared route guards & session-cookie response helper
│   │   ├── normalize.ts              # Colombia date formatting, URL & company/title canonicalization
│   │   ├── metrics.ts                # In-memory CandidateMetrics calculation (uses domain/scoring)
│   │   ├── queries.ts                # Paginated SQL queries, metrics aggregation, AdminOverviewTotals
│   │   ├── push.ts                   # VAPID Web Push delivery, expired subscription pruning, logging
│   │   ├── reminders.ts              # Orchestrates scheduled & manual reminders with dedupe + optional email fallback
│   │   └── mailer.ts                 # Gmail SMTP HTML templates (activation/reset & reminder emails)
│   ├── app/
│   │   ├── page.tsx                  # Candidate SSR dashboard entry (redirects to /login if unauth)
│   │   ├── admin/page.tsx            # Admin ranking & candidate inspector SSR entry
│   │   ├── login/page.tsx            # Sign-in + forgot password UI
│   │   ├── activar/page.tsx          # First-time activation & password reset flow
│   │   ├── setup-password/page.tsx   # Password setup view
│   │   └── api/
│   │       ├── auth/*                # login, logout, me, refresh, forgot-password, set-password, token-info
│   │       ├── vacancies/            # GET list (cursor pagination + filters)
│   │       ├── vacancies/[id]/       # PATCH status/feedback, POST click auto-mark
│   │       ├── push/                 # subscribe, test
│   │       ├── schedules/reminders/  # Vercel Schedules handler (10:00 & 18:00 COT)
│   │       ├── admin/                # overview, candidates/[slug], activation-link, reminders
│   │       └── skill/                # history, ingest, metrics (x-api-key protected)
│   └── components/
│       ├── VacancyDashboard.tsx      # Candidate PWA dashboard (filters, KPIs, push bell, toast undo)
│       ├── AdminDashboard.tsx        # Mentor dashboard (ranking, push badges, manual reminders, inspector)
│       ├── PwaRegistrar.tsx          # Service worker registration
│       ├── Skeletons.tsx             # Loading skeletons
│       └── VacancyTour.tsx           # Guided onboarding tour
├── public/
│   ├── manifest.json                 # PWA manifest
│   └── sw.js                         # Service Worker (caching + Web Push handlers)
├── scripts/
│   ├── onboard_candidate.ts          # CLI to create/update candidate + send activation email
│   ├── migrate_from_sheets.ts        # Legacy one-time Sheets → Neon migration
│   └── fix_dates_and_backfill_runs.ts # Historical backfill & date normalization utility
├── tests/
│   ├── domain-enums-and-architecture.test.ts # Enum contract + static purity & raw-string guardrails
│   ├── normalize.test.ts             # Dates, URLs, company/title tokens, applied-status tests
│   ├── metrics-and-rules.test.ts     # Scoring, 14d inaction archive, PATCH & click transitions
│   ├── ingest-and-reminders.test.ts  # Dedupe, zero_results counting, reminder copy & dedupe keys
│   └── auth-and-queries.test.ts      # scrypt, JWT, API key, cursor & ID parsing tests
├── docs/RUNBOOKS.md                  # Operational runbooks
├── .agents/                          # Antigravity / Gemini modular rules & project skills
├── .gemini/settings.json             # Gemini CLI / context discovery config
├── vercel.json                       # Vercel Schedules & function triggers
└── vitest.config.ts                  # Vitest configuration (@ alias -> src/)
```

## 3. Non-Negotiable Architecture & Code Rules

1. **Typed Domain Enums Only (`src/domain/enums.ts`)**:
   - Use `UserRole`, `PasswordTokenPurpose`, `VacancyTier`, `VacancyTierFilter`, `VacancyStatus`, `AppliedFlag`, `VacancyFilter`, `ReminderSlot`, `NotificationKind`, and `SearchAuditStatus`.
   - NEVER compare raw domain literals (`=== 'admin'`, `=== 'Pendiente'`, `=== 'activation'`, etc.) in `src/app/api/`, `src/lib/`, `src/components/`, or `scripts/`.
2. **Pure Domain Layer**:
   - `src/domain/` MUST remain framework-free so every business rule can be unit-tested without mocks, DB connections, or Next.js runtime.
3. **Auth & Route Guards**:
   - Use `src/lib/http.ts` in every API route handler. Always check ownership via `canAccessUserResource(auth.user, ownerUserId)`.
   - Never expose `passwordHash`, `tokenHash`, or raw refresh tokens in API responses. Use `sanitizeUser(user)`.
4. **Skill Contract Parity (`busqueda-empleo-*` ↔ `/api/skill/*`)**:
   - `/api/skill/ingest` accepts `{ candidate | candidateSlug, dateStr, top3, alternatives, explored, searchAudit, roadmap }`.
   - `searchAudit` active statuses include `ok`, `zero_results`, `checked`, and `empty` (via `isActiveSearchAuditStatus`).
   - `/api/skill/history` returns `sentUrls`, `sentCompanyTitles`, `exploredUrls`, `feedbackEntries`, `sentRows`, `exploredRows`.
   - `/api/skill/metrics` returns `{ ok, appUrl, totalCandidates, metrics }` consumed by `metrics_ranking.mjs`.
5. **Spanish UI & Mobile-First Safety**:
   - Every user-visible string MUST be natural Spanish.
   - Keep headers, pill buttons, and KPI grids responsive at `360px` mobile width without wrapping overlap or horizontal overflow.

## 4. Environment Variables

Required in `.env.local` (never commit secrets):

- `DATABASE_URL` — Neon PostgreSQL connection string
- `AUTH_SECRET` — HS256 JWT signing secret (≥ 16 chars, recommended 32+ bytes)
- `JOBPULSE_API_KEY` — shared key for `/api/skill/*` endpoints
- `NEXT_PUBLIC_APP_URL` — canonical app origin (`https://jobpulse-blond.vercel.app`)
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` — Web Push VAPID keys
- `GMAIL_USER` / `GMAIL_APP_PASSWORD` — Gmail SMTP credentials

## 5. Verification & Key Commands

```bash
# Install dependencies
npm install

# Local development server
npm run dev

# Push Drizzle schema to Neon PostgreSQL
npm run db:push

# Mandatory verification before finishing any change
npm run typecheck
npm test
npm run build

# Onboard a new candidate (from repo root)
npx dotenv -e .env.local -- npx tsx scripts/onboard_candidate.ts \
  --slug <slug> \
  --full-name "<Full Name>" \
  --short-name "<Short Name>" \
  --email "<email>" \
  --profile-title "<Target Profile>" \
  --send-email
```

## 6. Git & Deployment Workflow

- Always commit with SSH signature (`git commit -S -m "..."`) and the Gemini co-author trailer.
- Deploy to Vercel with `vercel --prod` after verifying `npm run typecheck && npm test && npm run build`.
- Operational details live in [docs/RUNBOOKS.md](./docs/RUNBOOKS.md).
