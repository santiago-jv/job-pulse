---
trigger: glob
globs:
  - "src/**/*.ts"
  - "src/**/*.tsx"
  - "tests/**/*.ts"
  - "scripts/**/*.ts"
---

# Architecture, SOLID & Typed Domain Enum Rules (`jobpulse`)

1. **Use Typed Domain Enums Everywhere (`src/domain/enums.ts`)**:
   - Import `UserRole`, `PasswordTokenPurpose`, `VacancyTier`, `VacancyTierFilter`, `VacancyStatus`, `AppliedFlag`, `VacancyFilter`, `ReminderSlot`, `NotificationKind`, and `SearchAuditStatus` instead of raw string literals.
   - Use helper parsers/guards: `isAdminRole`, `parseUserRole`, `resolvePasswordTokenPurpose`, `parseVacancyTier`, `parseVacancyTierFilter`, `parseVacancyFilter`, `isPendingStatus`, `isActiveSearchAuditStatus`, `mapReminderSlotToNotificationKind`.
   - Never write raw comparisons like `=== 'admin'`, `=== 'Pendiente'`, `=== 'Proceso iniciado'`, `=== 'No aplicó'`, `=== 'activation'`, `=== 'reset'`, `=== 'morning'`, `=== 'evening'`, or `=== 'manual'`.

2. **Layer Separation (SOLID)**:
   - `src/domain/`: pure business rules and enums — **zero** imports from `@/db`, `drizzle-orm`, `next/*`, `nodemailer`, `web-push`, or `@neondatabase`.
   - `src/db/`: Drizzle schema and lazy singleton DB client (`getDb()`).
   - `src/lib/`: infrastructure adapters (auth crypto, HTTP guards, SQL queries, mailer, Web Push, reminder orchestration).
   - `src/app/api/`: thin HTTP controllers delegating business rules to `src/domain/` and auth/cookie handling to `src/lib/http.ts`.
   - `src/components/`: presentation and client interactions only — never embed database or secret logic.

3. **No Duplicated Business Logic (DRY)**:
   - Adoption rate and ranking score MUST come from `src/domain/scoring.ts`.
   - Admin overview totals MUST come from `computeAdminOverviewTotals` in `src/lib/queries.ts`.
   - Vacancy PATCH and click auto-mark transitions MUST come from `src/domain/vacancy-rules.ts`.
   - Ingest batch deduplication and portal audit counting MUST come from `src/domain/ingest-rules.ts`.

4. **Mandatory Verification**:
   - Run `npm run typecheck`, `npm test`, and `npm run build` before declaring any code task complete.
