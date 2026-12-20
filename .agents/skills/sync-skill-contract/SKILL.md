---
name: sync-skill-contract
description: Safely update the contract between JobPulse /api/skill/* routes and the busqueda-empleo-* skill scripts.
---

# Sync Skill Contract Runbook

1. **Check Both Sides of the Contract:**
   - **Server (this repo):** `src/domain/enums.ts`, `src/domain/ingest-rules.ts`, `src/app/api/skill/{history,ingest,metrics}/route.ts`.
   - **Client (skills repo):** `~/.gemini/antigravity/skills/scripts/jobpulse_client.mjs`, `validate_vacancies.mjs`, and `metrics_ranking.mjs`.
2. **Enum Parity Checklist:**
   - `VacancyTier`: `'top'`, `'alternative'`
   - `VacancyStatus`: `'Pendiente'`, `'Proceso iniciado'`, `'Entrevista'`, `'No aplicó'`, `'Descartado por inacción'`, `'Cerrada / Expirada'`, `'Oferta / Contratado'`
   - `AppliedFlag`: `'Sí'`, `'No'`
   - `SearchAuditStatus`: active statuses `'ok'`, `'zero_results'`, `'checked'`, `'empty'`; inactive `'blocked_login'`, `'error'`
3. **Verify Both Sides:**
   - Run `npm run typecheck && npm test && npm run build` inside `jobpulse`.
   - Run `node ~/.gemini/antigravity/skills/busqueda-empleo-general/scripts/check_health.mjs` and `node ~/.gemini/antigravity/skills/scripts/metrics_ranking.mjs`.
