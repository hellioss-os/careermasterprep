# Database

Source: `src/db/schema.ts`. SQL: `drizzle/`. Postgres 18 on Neon.

## Ownership
`profiles.user_id` is the Neon Auth user id. Every other table has `user_id` referencing it with `on delete cascade`, so deleting the profile
deletes everything. There is no foreign key into `neon_auth`, which the managed service owns.

| Table | Holds | Notes |
| --- | --- | --- |
| `profiles` | goals, languages, declared right to work, time zone | created on first sign-in |
| `career_facts` | facts with status suggested, confirmed or rejected | suggestions keep the exact source passage |
| `documents` | file name, type, size, hash, extracted text | bytes are in the private bucket; one row per person and file hash |
| `jobs` | posting as saved; unknown values are null | unique per person and `dedupe_key` |
| `job_fits` | each fit check with engine, gates, dimensions, evidence | kept as history |
| `cv_versions` | structured CV; every bullet lists fact ids | |
| `applications` | current stage, dates, next action, links | job and CV links become null if those are deleted |
| `application_events` | append-only history | a mistake is fixed by adding `stage_corrected` |
| `messages` | pasted recruiter messages and the suggestion made | suggestion is pending until approved or dismissed |
| `interview_sessions`, `interview_turns`, `interview_feedback` | practice | primary key (session, position) stops duplicate turns |
| `assessment_attempts` | answers and score | |
| `ai_runs` | feature, model, outcome, time taken | no prompt or answer text |

## Rules
- Day-only values are `date`. Moments are `timestamptz`.
- A change and its history entry are written in one statement or one `batch`.
- `submitted_on` is only what the person entered. The app never fills in today's date.
- Access control is in the data layer, not row level security: the app connects as one role. Each area has a test with a second user who must get nothing.

## Migrations
```bash
npm run db:generate -- --name what_changed
npm run db:migrate -- --expect <part of the target host name>
```
The script refuses to run unless the host matches `--expect`. Try a migration on `dev` first.

## Rollback
1. Code: redeploy the previous Vercel deployment.
2. Schema: write a new forward migration that undoes the change. Do not edit an applied one.
3. Data: Neon can restore a branch to a moment within its history window (6 hours on the current plan). Restore to a new branch, check it, then switch.
