# Changelog

All notable changes to **JobPulse** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-20

### Added
- **Clean Architecture & Pure Domain Layer (`src/domain/`):**
  - `enums.ts` — Single source of truth for all typed domain enums (`UserRole`, `PasswordTokenPurpose`, `VacancyTier`, `VacancyTierFilter`, `VacancyStatus`, `AppliedFlag`, `VacancyFilter`, `ReminderSlot`, `NotificationKind`, `SearchAuditStatus`) and parser/guard helpers.
  - `scoring.ts` — Unified adoption-rate and weighted ranking-score formulas shared across in-memory and SQL metrics.
  - `vacancy-rules.ts` — Pure PATCH state transitions and click-to-apply auto-mark logic.
  - `ingest-rules.ts` — Batch deduplication and active `searchAudit` portal counting.
  - `reminder-rules.ts` — Pending-vacancy classification, Spanish reminder copy builder, and deterministic deduplication keys.
- **Shared HTTP Guards (`src/lib/http.ts`):** Centralized authentication, admin authorization, API-key verification, resource-ownership checks, positive integer ID parsing, and sliding session cookie attachment.
- **Testing Suite (`tests/`):** Vitest configuration and 32 passing tests covering normalization, auth cryptography, JWTs, cursors, scoring, state transitions, ingest deduplication, reminders, and static architecture/raw-string guardrails.
- **GitHub Actions CI (`.github/workflows/ci.yml`):** Automated `typecheck`, `test`, and `build` pipeline on pushes to `main` and pull requests.
- **Core Platform:**
  - Next.js 15 App Router PWA with candidate dashboard (`/`), mentor/admin analytics (`/admin`), activation/reset flow (`/activar`), and dual-cookie JWT + sliding 365-day refresh session auth.
  - Neon Serverless PostgreSQL schema managed via Drizzle ORM (`users`, `password_tokens`, `refresh_tokens`, `vacancies`, `explored_vacancies`, `search_runs`, `push_subscriptions`, `notification_logs`).
  - Web Push (VAPID) notifications auto-triggered on new `top` vacancy ingestion, plus scheduled daily reminders via Vercel Schedules (`10:00` and `18:00` `America/Bogota`).
  - Gmail SMTP integration for activation/reset links and optional reminder fallback emails.
- **Documentation & AI-Agent Config:** Added `README.md`, `CHANGELOG.md`, `LICENSE`, `GEMINI.md`, `AGENTS.md`, `.gemini/settings.json`, `.agents/rules/*`, `.agents/skills/*`, and `docs/RUNBOOKS.md`.

### Fixed
- Counted `zero_results` as an active portal status inside `POST /api/skill/ingest` (`countActiveSearchAuditPortals`) so audited zero-result portals are accurately tracked in `search_runs`.

[1.0.0]: https://github.com/santiago-jv/job-pulse/releases/tag/v1.0.0
