# Progress

Status on 26 December 2026: **first release is live.** Details in `docs/RELEASE_REPORT.md`.

| Milestone | State |
| --- | --- |
| Access checked: GitHub, Neon, Vercel | done |
| Research and licence audit | done |
| Foundation and shared contracts | done |
| Tracker, jobs, CV, practice, profile and settings | done |
| Merge, full tests, independent review and fixes | done |
| Production database, deployment, smoke test | done |
| Gemini key, Gmail, email verification | waiting for the owner, see `docs/BLOCKERS.md` |

## To continue in a new session
1. Read `CLAUDE.md`, this file, `docs/CONTRACTS.md` and `docs/BLOCKERS.md`.
2. Use only the Daffa Neon account and the Hellioss Vercel team for this repository.
3. `.env.local` is not in git. Make it from `.env.example` with values from the Neon `dev` branch, never from `main`.
4. Every push to the default branch goes to production.
5. The storage variables are named `STORAGE_*` because hosts reserve `AWS_*`.
