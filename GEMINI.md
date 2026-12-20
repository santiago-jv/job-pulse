# JobPulse Web App — Gemini Context (`GEMINI.md`)

This repository is the Next.js 15 + Neon PostgreSQL PWA for **JobPulse**. Read [AGENTS.md](./AGENTS.md) as the canonical architecture handbook; this file provides the fast-start Gemini contract, rules, workflows, and runbooks.

@AGENTS.md

## Quick Rules for Gemini

1. **Language policy**: Code, comments, identifiers, tests, commits, and docs are strictly **English**. User-facing app copy (UI labels, error responses shown to candidates, push notifications, emails) is strictly **Spanish**.
2. **Typed domain enums only**: All domain state/role/tier/filter/notification checks MUST use the `as const` enums and helpers in `src/domain/enums.ts` (`UserRole`, `PasswordTokenPurpose`, `VacancyTier`, `VacancyTierFilter`, `VacancyStatus`, `AppliedFlag`, `VacancyFilter`, `ReminderSlot`, `NotificationKind`, `SearchAuditStatus`). Raw domain string comparisons (`=== 'admin'`, `=== 'Pendiente'`, `=== 'Proceso iniciado'`, etc.) are forbidden and enforced by `tests/domain-enums-and-architecture.test.ts`.
3. **Pure domain layer (`src/domain/`)**: Zero imports from `@/db`, `drizzle-orm`, `next/*`, `nodemailer`, or `web-push` are allowed in `src/domain/`. Enforced statically by Vitest.
4. **SOLID & HTTP guard hygiene**:
   - Use shared route guards from `src/lib/http.ts` (`requireAuthenticatedUser`, `requireAdminUser`, `requireSkillApiKey`, `canAccessUserResource`, `parsePositiveIntId`, `jsonWithRefreshedSession`).
   - Keep pure business rules in `src/domain/*-rules.ts` and `src/domain/scoring.ts`. Never duplicate score or adoption-rate formulas.
   - Keep all database schema definitions in `src/db/schema.ts` and push changes with `npm run db:push`.
5. **Mandatory verification before finishing any code change**:
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
6. **Git signing & hygiene**:
   - Always use SSH-signed commits (`git commit -S -m "..."`) and annotated signed tags (`git tag -s`).
   - Include the `Co-authored-by: Gemini (Antigravity) <176961590+gemini-code-assist[bot]@users.noreply.github.com>` trailer on every agent commit.
   - Never pass `--no-gpg-sign` and never commit `.env.local`, `.vercel/`, or secrets.

## Modular Rules & Runbooks

- Rules:
  - [.agents/rules/architecture-and-solid.md](./.agents/rules/architecture-and-solid.md)
  - [.agents/rules/api-security-and-contracts.md](./.agents/rules/api-security-and-contracts.md)
  - [.agents/rules/ui-language-and-responsive.md](./.agents/rules/ui-language-and-responsive.md)
  - [.agents/rules/git-signing-and-release.md](./.agents/rules/git-signing-and-release.md)
- Operational Runbooks & Skills:
  - [docs/RUNBOOKS.md](./docs/RUNBOOKS.md)
  - [.agents/skills/deploy-jobpulse/SKILL.md](./.agents/skills/deploy-jobpulse/SKILL.md)
  - [.agents/skills/onboard-candidate/SKILL.md](./.agents/skills/onboard-candidate/SKILL.md)
  - [.agents/skills/sync-skill-contract/SKILL.md](./.agents/skills/sync-skill-contract/SKILL.md)
- Schedules & Deployment: [vercel.json](./vercel.json)
- Production URL: `https://jobpulse-blond.vercel.app`
