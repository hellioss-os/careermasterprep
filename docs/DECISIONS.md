# Decisions

| # | Decision | Reason |
| --- | --- | --- |
| 1 | Neon Auth instead of self-hosted Better Auth | The brief prefers it when genuinely available. Checked on the project: it is. |
| 2 | Neon Object Storage instead of Vercel Blob | Available in this region, private, and no second provider to set up. |
| 3 | Rule-based engines before AI | The app has to be useful and honest with no key. |
| 4 | `STORAGE_*` variable names, not `AWS_*` | Hosts reserve the AWS names. |
| 5 | Production and development on separate Neon branches | Tests never touch production data. |
| 6 | Right to work is declared, never inferred | Required by the brief. Silence in a posting is "unverified". |
| 7 | No fetching of LinkedIn, Indeed or Glassdoor | Their terms forbid automated access. Paste works. |
| 8 | Gemini needs both a key and `GEMINI_MODEL` | Model names change. Guessing one would fail in a confusing way. |
| 9 | Email verification off for the first release | Shared sender is rate limited. See `docs/SECURITY.md`. |
| 10 | Case and question content in code | Arithmetic is tested and changes are reviewed. |
| 11 | Work is committed to the session branch and deployed from it | `main` did not exist, and creating it is the owner's call. |
| 12 | New Vercel project `careermasterprep` in the Hellioss team | None existed for this repository. The two existing projects belong to other work and must not be overwritten. |

## Models used for development
The brief asks for a specific model and effort. The session's model is chosen in the app, not by the work itself. Build workers ran at the requested effort.

## Approvals
`new-app-from-reference` asks for live approval of the brief, the decision table, the plan and the release. The owner supplied the brief and PRD and asked for autonomous
progress. That covers the brief, the plan and deploying a first release. The keep, change and drop table in `replica/decisions.md` follows the PRD but was **not** separately approved,
and is listed in `docs/BLOCKERS.md` for the owner to look at.
