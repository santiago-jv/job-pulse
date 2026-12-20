---
trigger: glob
globs:
  - "src/app/api/**/*.ts"
  - "src/lib/**/*.ts"
---

# API Security & External Skill Contract Rules (`jobpulse`)

1. **Always Use Shared Route Guards (`src/lib/http.ts`)**:
   - Candidate routes: `requireAuthenticatedUser()` + `canAccessUserResource(auth.user, ownerUserId)`.
   - Admin routes: `requireAdminUser()`.
   - Skill automation routes (`/api/skill/*`): `requireSkillApiKey(req)`.
   - Always return responses using `jsonWithRefreshedSession(data, auth.refreshedTokens)` so sliding cookie refreshes persist cleanly.
   - Validate numeric route params with `parsePositiveIntId(id)`.

2. **Sensitive Data Protection**:
   - Always compare secrets (`JOBPULSE_API_KEY`, scrypt hashes) using `crypto.timingSafeEqual`.
   - Store password reset/activation tokens and refresh tokens only as SHA-256 hashes (`sha256Hex`).
   - Never return `passwordHash`, `tokenHash`, or full user DB rows to the client; always pass user objects through `sanitizeUser()`.

3. **Skill API Contract Backward Compatibility**:
   - Do not break response fields consumed by `~/.gemini/antigravity/skills/scripts/jobpulse_client.mjs` or `metrics_ranking.mjs`.
   - `/api/skill/ingest` MUST remain idempotent via `normalizedUrl` and `normalizedCompanyTitle` deduplication and trigger `sendNewVacanciesPush` only for newly inserted `VacancyTier.Top` vacancies.
   - Count active `searchAudit` portals via `countActiveSearchAuditPortals()` so `zero_results` is counted accurately alongside `ok`, `checked`, and `empty`.
