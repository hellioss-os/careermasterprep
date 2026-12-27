# Progress

Status on 27 December 2026: **v5 is live.** Details in `docs/RELEASE_REPORT.md`, requirements in `docs/ACCEPTANCE_V5.md`.

| Milestone | State |
| --- | --- |
| First release | done |
| V5 audit, contracts, additive migration | done |
| Vacancies and sponsorship evidence | done |
| One-page and two-page CV layouts, tailoring, history | done |
| Batch preparation and tracker stages | done |
| Independent review and fixes | done |
| Production migration, deployment, smoke test | done |
| Gemini key, Gmail, `main` branch, email verification | waiting for the owner, see `docs/BLOCKERS.md` |

## To continue in a new session
1. Read `CLAUDE.md`, this file, `docs/CONTRACTS.md` and `docs/BLOCKERS.md`.
2. Use only the Daffa Neon account and the Hellioss Vercel team for this repository.
3. `.env.local` is not in git. Make it from `.env.example` with values from the Neon `dev` branch, never from `main`.
4. Every push to the default branch goes to production, unless the last commit's subject starts with `[hold]`.
5. A migration goes to production before the code that needs it. Take a snapshot first.
6. The private CV references are not in git. Without them, `docs/CV_TEMPLATE_SPEC.md` has the measurements.
7. Database tests are slow from far away (about 220 ms a call). Run the files in small groups side by side.
