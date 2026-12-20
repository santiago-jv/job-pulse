---
name: deploy-jobpulse
description: Verify, build, and deploy JobPulse to Vercel production with database schema sync and post-deploy smoke checks.
---

# Deploy JobPulse Runbook

1. **Schema Check (only if `src/db/schema.ts` changed):**
   ```bash
   npm run db:push
   ```
2. **Mandatory Local Validation:**
   ```bash
   npm run typecheck
   npm test
   npm run build
   ```
3. **Production Deployment (only after explicit confirmation or user request):**
   ```bash
   vercel --prod
   ```
4. **Post-Deploy Smoke Checks:**
   - Verify `https://jobpulse-blond.vercel.app/login` returns HTTP 200.
   - Verify `/api/skill/metrics` with `x-api-key` returns `{ ok: true, totalCandidates, metrics }`.
   - Confirm Vercel Schedules (`daily-apply-reminders-morning`, `daily-apply-reminders-evening`) are active in Vercel Dashboard / CLI.
   - Check runtime logs for any `5xx`, VAPID, or DB errors.
