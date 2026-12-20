---
trigger: always_on
---

# Git Signing, Hygiene & Deployment Rules (`jobpulse`)

1. **Mandatory Signed Commits & Tags**:
   - Always sign Git commits (`git commit -S -m "..."`) and annotated tags (`git tag -s`).
   - Never pass `--no-gpg-sign` or disable `commit.gpgsign`.
   - Verify with `git log -1 --show-signature`.

2. **Required Co-Author Trailer**:
   - End every agent commit message (after a blank line) with:
     ```text
     Co-authored-by: Gemini (Antigravity) <176961590+gemini-code-assist[bot]@users.noreply.github.com>
     ```

3. **Never Commit Secrets or Build Artifacts**:
   - Never stage `.env.local`, `.vercel/`, `node_modules/`, `.next/`, or `tsconfig.tsbuildinfo`.
   - Confirm before deploying to production (`vercel --prod`) or modifying production Neon database data.
