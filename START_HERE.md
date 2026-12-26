# MasterPrep v4 — unattended kickoff

## 0. Before leaving Claude Code unattended (one-time)
1. Open Claude Code **inside** your local clone of `hellioss-os/careermasterprep`.
2. Copy `CLAUDE.md`, `MASTER_PROMPT.md`, and `docs/` into the project root. The bundled `REFERENCE_SKILL_REVIEW.md` is for reference, **not** a replacement for the installed skill.
3. Verify GitHub, Neon, Vercel, Figcraft integrations are visible in Claude Code. Existing connection does not imply permissions; missing permissions become blockers, not prompts that stall all work.
4. If desired, preconfigure Neon database URL and authentication/storage secrets in Claude Code's local environment or deployment settings **without committing them**. Do not paste secrets into the prompt. Ensure the target Vercel and Neon projects are the intended Daffa projects.
5. No Gemini API key will be supplied until **after initial deployment**. This is intentional; do not request it.
6. Start Claude Code with your normal permission settings. No prompt can override required OS, tool, OAuth, or billing approval dialogs. Do not use `--dangerously-skip-permissions` or disable safeguards just to run unattended.
7. Paste `MASTER_PROMPT.md`. Let it run. Return later to `docs/PROGRESS.md`, `docs/BLOCKERS.md`, and `docs/RELEASE_REPORT.md`.

## Outcome expected
- Functional authenticated web app and Neon persistence when existing credentials permit.
- All AI-dependent features available in clearly marked **Demo / AI not configured** mode with deterministic, explicitly synthetic fixtures; no fake real job listings or claims of live AI.
- Vercel deployment attempted using existing authorized project; record truthful result and any blocked external steps.
- After deployment, add Gemini key to Vercel and local env, then run the post-key verification checklist in `docs/NO_KEY_AND_POST_KEY.md`.

## Priority
The project must keep working even without Gemini. Do not delay PRD, design, auth, tracker, CV upload, or deploy waiting for AI keys. Never put personal CVs or email data into this public repository.
