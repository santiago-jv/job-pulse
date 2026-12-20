# JobPulse

**Full-stack Next.js 15 PWA & Neon PostgreSQL platform for daily job-search tracking, candidate analytics, Web Push alerts, and automated apply reminders.**

[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000?logo=next.js&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Neon PostgreSQL](https://img.shields.io/badge/Neon-PostgreSQL-00E599?logo=postgresql&logoColor=00352B)](https://neon.tech)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle-ORM-C5F74F?logo=drizzle&logoColor=111111)](https://orm.drizzle.team)
[![Vitest](https://img.shields.io/badge/Vitest-32_passing-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev)
[![Vercel](https://img.shields.io/badge/Vercel-Production-000000?logo=vercel&logoColor=white)](https://jobpulse-blond.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

🌐 **Live Production:** [https://jobpulse-blond.vercel.app](https://jobpulse-blond.vercel.app)

---

## Overview

JobPulse centralizes daily job-search operations for multiple candidates and their mentor in a fast, mobile-first Progressive Web App. Automated job-search agents ingest verified daily batches, deduplicate against history, trigger instant Web Push notifications, and send scheduled reminders so candidates apply on time and leave actionable feedback.

### Core Features

- **Candidate PWA Dashboard (`/`)** — Installable mobile/desktop app with cursor-paginated vacancies, status filters (`Pendientes`, `Aplicadas`, `Entrevistas`, `No aplicó`, `Cerradas / Otras`), debounced search, quick-pitch copy, feedback chips, and one-tap click-to-apply auto-tracking with Undo toast.
- **Admin / Mentor Analytics (`/admin`)** — Live candidate ranking powered by unified adoption-rate and weighted scoring formulas, active push device counts, search-run audit summaries, activation/reset link generator, manual reminder triggers, and per-candidate inspector.
- **Web Push Notifications (VAPID)** — End-to-end subscription lifecycle (`public/sw.js`, `/api/push/subscribe`, `/api/push/test`), automatic delivery when new `top` vacancies are ingested, deduplicated `notification_logs`, and automatic cleanup of expired `404`/`410` subscriptions.
- **Automated Scheduled Reminders** — Daily reminders via Vercel Schedules (`vercel.json`) at `10:00` and `18:00` (`America/Bogota`) classifying pending vacancies as *fresh* (≤ 3d), *standard*, or *expiring soon* (10–13d before the 14-day inaction archive).
- **Idempotent Skill API (`/api/skill/*`)** — `x-api-key`-protected endpoints for history/feedback reads, batch ingestion with URL + company/title deduplication, `searchAudit` portal coverage counting (`ok`, `zero_results`, `checked`, `empty`), and global metrics export.
- **AI-Agent Ready** — Ships with `GEMINI.md`, `AGENTS.md`, `.gemini/settings.json`, modular `.agents/rules/`, repo skills, and operational runbooks.

---

## Clean Architecture

JobPulse separates pure business rules from framework, database, and transport adapters. Static Vitest guardrails enforce that `src/domain/` has zero imports from Drizzle, Next.js, Nodemailer, or `web-push`, and forbid raw domain string comparisons in controllers, services, and UI components.

```mermaid
flowchart LR
  Agents["Daily Search Skills<br/>(busqueda-empleo-*)"] -->|x-api-key| SkillAPI["/api/skill/*"]
  Users["Candidates & Mentor<br/>(PWA / Browser)"] -->|JWT + Refresh Cookie| AppAPI["/api/vacancies, /admin, /push"]
  Schedules["Vercel Schedules<br/>(10:00 & 18:00 COT)"] --> SchedAPI["/api/schedules/reminders"]

  SkillAPI --> Guards["src/lib/http.ts<br/>Auth & Session Guards"]
  AppAPI --> Guards
  Guards --> Domain["src/domain/<br/>Pure Enums & Business Rules"]
  SchedAPI --> Reminders["src/lib/reminders.ts"]
  Reminders --> Domain

  Domain --> DB[("Neon PostgreSQL<br/>(Drizzle ORM)")]
  Reminders --> Push["Web Push (VAPID)<br/>& Gmail SMTP"]
  SkillAPI --> Push
```

### Directory Map

```text
jobpulse/
├── src/
│   ├── domain/       # Pure enums (enums.ts), scoring, vacancy/ingest/reminder rules
│   ├── db/           # Drizzle PostgreSQL schema & lazy Neon DB singleton
│   ├── lib/          # auth, http guards, normalize, metrics, queries, push, reminders, mailer
│   ├── app/          # Next.js 15 App Router pages & REST API route handlers
│   └── components/   # VacancyDashboard, AdminDashboard, PwaRegistrar, Skeletons, VacancyTour
├── public/           # PWA manifest, icons, Service Worker (sw.js)
├── scripts/          # Candidate onboarding & maintenance CLIs
├── tests/            # Vitest unit tests + static architecture/raw-string guardrails
├── docs/RUNBOOKS.md  # Operational runbooks
├── .agents/          # Antigravity / Gemini modular rules & skills
├── .gemini/          # Gemini context discovery config
├── vercel.json       # Vercel Schedules configuration
└── vitest.config.ts  # Vitest configuration
```

---

## Security & Authentication

- **Dual-cookie session model:** `jp_access` (HS256 JWT, 1h TTL) + `jp_refresh` (opaque sliding 365-day token stored as a SHA-256 hash in `refresh_tokens`).
- **Password & API-key hardening:** Passwords hashed with `crypto.scryptSync`; passwords and `JOBPULSE_API_KEY` verified with `crypto.timingSafeEqual`.
- **Single-use activation/reset tokens:** Stored only as SHA-256 hashes in `password_tokens` with expiration checks.
- **Role & ownership enforcement:** Shared guards (`requireAuthenticatedUser`, `requireAdminUser`, `canAccessUserResource`) ensure candidates only access their own records and sensitive fields are stripped via `sanitizeUser()`.

---

## API Reference

| Group | Method & Path | Auth | Purpose |
|---|---|---|---|
| **Auth** | `POST /api/auth/login` | Public | Email/password login; sets `jp_access` & `jp_refresh` cookies |
| | `POST /api/auth/logout` | Cookie | Revokes session cookies |
| | `GET /api/auth/me` | Cookie | Returns sanitized active user |
| | `POST /api/auth/refresh` | Refresh Cookie | Rotates/refreshes access token |
| | `POST /api/auth/forgot-password` | Public | Emails activation or reset link |
| | `GET /api/auth/token-info` | Public | Validates activation/reset token metadata |
| | `POST /api/auth/set-password` | Token | Sets password and signs user in |
| **Vacancies** | `GET /api/vacancies` | Cookie | Cursor-paginated vacancies with status, tier & search filters |
| | `PATCH /api/vacancies/[id]` | Cookie | Updates status, feedback, applied date, or undoes auto-apply |
| | `POST /api/vacancies/[id]/click` | Cookie | Tracks click and auto-marks pending vacancies as `Proceso iniciado` |
| **Push** | `POST /api/push/subscribe` | Cookie | Registers or updates a browser Web Push subscription |
| | `POST /api/push/test` | Cookie | Sends a test push notification to the authenticated user |
| **Schedules** | `POST /api/schedules/reminders` | Vercel Schedule | Runs morning (`10:00`) / evening (`18:00` COT) reminder sweep |
| **Admin** | `GET /api/admin/overview` | Admin | Global KPIs and candidate ranking list |
| | `GET /api/admin/candidates/[slug]` | Admin | Candidate metrics, recent runs, and filtered vacancies |
| | `POST /api/admin/candidates/[slug]/activation-link` | Admin | Generates (and optionally emails) activation/reset link |
| | `POST /api/admin/reminders` | Admin / API Key | Manually triggers pending-vacancy reminders |
| **Skill** | `GET /api/skill/history` | `x-api-key` | Deduplication history & feedback entries for a candidate |
| | `POST /api/skill/ingest` | `x-api-key` | Idempotently ingests daily batch & triggers Web Push |
| | `GET /api/skill/metrics` | `x-api-key` | Global ranking metrics across all active candidates |

---

## Local Development

### 1. Install & Configure

```bash
npm install
cp .env.example .env.local # fill in your credentials (never commit .env.local)
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | Neon Serverless PostgreSQL connection string |
| `AUTH_SECRET` | HS256 JWT signing secret (minimum 16 characters; 32+ recommended) |
| `JOBPULSE_API_KEY` | Shared secret for `x-api-key` on `/api/skill/*` |
| `NEXT_PUBLIC_APP_URL` | Canonical origin (`https://jobpulse-blond.vercel.app` or `http://localhost:3000`) |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Public VAPID key for browser push subscriptions |
| `VAPID_PRIVATE_KEY` | Private VAPID key for Web Push delivery |
| `VAPID_SUBJECT` | `mailto:` contact URI for VAPID claims |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | Gmail SMTP credentials for activation & fallback reminder emails |

### 2. Push Schema & Start Dev Server

```bash
npm run db:push # push Drizzle schema to Neon PostgreSQL
npm run dev     # start Next.js Turbopack on http://localhost:3000
```

### 3. Verify Changes

```bash
npm run typecheck # tsc --noEmit
npm test          # vitest run (unit + static architecture guardrails)
npm run build     # production Next.js build
```

### 4. Onboard a New Candidate

```bash
npx dotenv -e .env.local -- npx tsx scripts/onboard_candidate.ts \
  --slug <unique_slug> \
  --full-name "<Full Name>" \
  --short-name "<Short Name>" \
  --email "<email@example.com>" \
  --profile-title "<Target Role Title>" \
  --send-email
```

---

## Deployment

Deploy to Vercel production after local checks pass:

```bash
npm run typecheck && npm test && npm run build
vercel --prod
```

Vercel automatically registers the two daily reminder schedules declared in [vercel.json](./vercel.json).

---

## AI-Agent Documentation & Runbooks

This repository is structured for smooth collaboration with Gemini / Antigravity and other coding agents:

- [GEMINI.md](./GEMINI.md) — Fast-start Gemini contract & verification rules
- [AGENTS.md](./AGENTS.md) — Canonical architecture handbook & directory map
- [.gemini/settings.json](./.gemini/settings.json) — Context discovery configuration
- [.agents/rules/](./.agents/rules) — Modular glob-scoped rules (architecture/SOLID, API security, UI/responsive, git signing)
- [.agents/skills/](./.agents/skills) — Workflow runbooks (`deploy-jobpulse`, `onboard-candidate`, `sync-skill-contract`)
- [docs/RUNBOOKS.md](./docs/RUNBOOKS.md) — Operational procedures (DB, VAPID, schedules, smoke checks)
- [CHANGELOG.md](./CHANGELOG.md) — Release history

---

## License

Released under the [MIT License](./LICENSE).
