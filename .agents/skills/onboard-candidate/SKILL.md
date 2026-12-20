---
name: onboard-candidate
description: Register a new candidate in JobPulse PostgreSQL, send their activation email, and wire them into the busqueda-empleo-* skill suite.
---

# Onboard Candidate Runbook

1. **Pick a Unique Collision-Free Slug** (lowercase, no spaces; verify it does not collide with existing slugs or validator regex checks in `~/.gemini/antigravity/skills/scripts/validate_vacancies.mjs`).
2. **Create/Update the User in Neon DB & Send Activation Email:**
   ```bash
   npx dotenv -e .env.local -- npx tsx scripts/onboard_candidate.ts \
     --slug <slug> \
     --full-name "<Full Name>" \
     --short-name "<Short Name>" \
     --email "<email@example.com>" \
     --profile-title "<Target Role Title>" \
     --send-email
   ```
   Verify output JSON has `"ok": true` and `"emailSent": true`.
3. **Wire Skill Suite (`~/.gemini/antigravity/skills/`):**
   - Create `busqueda-empleo-<slug>/` with `SKILL.md`, `sheets_config.json`, `resources/cv_profile.json`, `historial_vacantes.md`, and `scripts/{sync_sheets,generate_cvs,send_email}.mjs`.
   - Add `<slug>` to `validate_vacancies.mjs`, `busqueda-empleo-general/SKILL.md`, and `busqueda-empleo-general/scripts/check_health.mjs`.
4. **Verify Integration:**
   - Run `node ~/.gemini/antigravity/skills/busqueda-empleo-general/scripts/check_health.mjs`.
   - Run `node ~/.gemini/antigravity/skills/busqueda-empleo-<slug>/scripts/sync_sheets.mjs --action read`.
