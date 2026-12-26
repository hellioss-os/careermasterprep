# MasterPrep Career: product requirements v1.1
Status: final for the first release. Date: 2026-12-26. Changes from the v1.0 baseline are listed at the end.

## Vision
An integrated, consulting-first career operating system that discovers and ranks jobs, prepares role-specific truthful CVs, tracks applications and communications, and delivers evidence-based interview and assessment practice.

## Persona and jobs-to-be-done
Primary: final-year business/management student seeking entry-level consulting and strategy roles in Indonesia/Singapore. Secondary: early-career FMCG/tech/strategy applicants. The applicant wants one place to identify opportunities, know what was submitted, know what stage each application is in, and practice the next interview skill. Work authorization, graduation eligibility, target geography, role, salary preferences, and language must be editable; never infer sensitive eligibility.

## User journeys
1. Sign in -> set preferences -> privately upload DOCX/PDF -> review and confirm extracted career facts.
2. Add job URL/text -> parse title/company/location/source/date -> evaluate eligibility + explainable fit -> save or reject.
3. Open saved job -> tailor CV from verified facts -> preview diff -> export DOCX/PDF -> mark submitted manually.
4. Connect Gmail with consent -> sync recruitment emails -> show source-linked suggested stage changes -> user approves -> append event history.
5. Open application -> choose behavioral or consulting case practice -> complete turn-based text/voice interview -> receive rubric-based feedback -> save progress.
6. Dashboard -> see urgent deadlines, current pipeline, next-best preparation actions.

## Requirements and priorities
P0: secure auth, user profile, application CRUD/stage history, deadlines, job import from URL/paste, CV upload and private storage, fact extraction/review, job-fit rationale, responsive dashboard, stable persistence, test/deploy.
P1: DOCX in-place editing with preserved styling, PDF export and visual verification, CV versions per application, Gmail read-only sync + stage suggestions, behavioral interview, one original structured profitability case, evidence-linked AI feedback, basic job-source discovery where permitted.
P2: expanded case library and voice, salary/review aggregation with attribution, company-specific interview mode, assessment lab, scheduled monitoring, LinkedIn message import (manual first), analytics.
Out of scope for first release: automatic LinkedIn submission, private LinkedIn inbox scraping, paywall bypass, unrestricted Glassdoor/Indeed scraping, native iOS app, payments, multi-tenant enterprise administration.

## Detailed acceptance criteria
- Auth: unauthenticated requests cannot read any user data; users cannot read another user's application or file even with guessed IDs.
- Tracker: CRUD persists; stages have timestamped event history; manual corrections are possible; each application links its job, CV version, and next action.
- Job: URL/text import never invents company, salary, or date; missing fields are labeled unknown; canonical URL + company/title/location dedupe; every fit assessment has evidence and explicit eligibility gates.
- CV: source document preserved; suggestions cite source facts; no invented achievements; DOCX export editable; PDF generated; detect unexpected pagination and text loss; support user's two-page PDF and three-page DOCX as separate test fixtures held privately.
- Gmail: OAuth read-only scope where feasible; sync is user-triggered initially; suggested status changes show evidence and confidence; never silently change stages; revocation and deletion paths.
- Interview: one behavioral session and one original case complete; case state prevents premature disclosure; rubric feedback refers to actual transcript turns; session recoverable after refresh.
- Mobile: usable at 375px width; desktop responsive; keyboard accessible; no horizontal overflow.
- Deployment: Vercel production URL, correct Neon production DB, secrets in environment, migrations applied, smoke tests passing, rollback documented.

## AI quality
Use Gemini server-side with JSON schema validation, retries with bounds, model version logging, rate limits, and prompt injection resistance. Treat job descriptions and emails as untrusted data, not instructions. Human approval for consequential outputs. Voice first iteration: record/transcribe/respond rather than continuous low-latency streaming.

## Success metrics
All active applications tracked; no data-loss in critical flows; truthful CV output; end-to-end job -> CV -> application -> interview workflow demonstrated; clear evidence for inferred stages and match recommendations. Do not claim job-offer improvements without evidence.

## User stories and release scope
| ID | As an applicant I can | Route | Priority |
| --- | --- | --- | --- |
| U1 | create an account, sign in and out, reset my password, export and delete my data | `/auth/*`, `/settings` | P0 |
| U2 | say what I am aiming for, my languages and my right to work, or decline to | `/onboarding`, `/settings` | P0 |
| U3 | keep a list of career facts, and confirm or reject what was read from my CV | `/profile` | P0 |
| U4 | add a job by link, text or hand, correct what was read, and see what the posting did not state | `/jobs/new`, `/jobs` | P0 |
| U5 | see whether I am eligible and how well I fit, with the evidence behind each statement | `/jobs/[id]` | P0 |
| U6 | track an application through its stages with deadlines, next actions and full history | `/applications` | P0 |
| U7 | see on one page what needs doing next | `/dashboard` | P0 |
| U8 | upload and download my CV privately | `/cv` | P0 |
| U9 | build CV versions whose every line rests on a confirmed fact, and export DOCX and PDF | `/cv/[id]` | P1 |
| U10 | change text in my own DOCX without losing its formatting | `/cv` | P1 |
| U11 | paste a recruiter message and approve or dismiss a suggested stage change | `/applications/[id]` | P1 |
| U12 | practise a behavioural interview and one original case, and get feedback that cites my words | `/interview` | P1 |
| U13 | practise numerical and verbal questions with worked answers | `/assessments` | P1 |
| U14 | ask AI for job analysis, CV wording and interview feedback once a key exists | several | P1, needs a key |
| U15 | sync recruitment email from Gmail | none yet | P1, needs a Google OAuth app |

## What "no key" means here
Three kinds of output, always labelled:
- **Rule-based check**: computed by this app's own code from the person's real records. Works today.
- **AI**: a model answered. Not available until a key and a model are configured.
- **Demo**: a fixed made-up example. Never mixed with real records.

Rule-based features replace nothing silently: where a rule cannot judge something, the screen says so.

## Changes from v1.0
- Job fit, message suggestions, CV truth checks and interview feedback run on fixed rules first, so P0 and P1 are useful without AI.
- Fit dimensions and weights are set for entry-level consulting (see `docs/REUSE_AUDIT.md` section 2.1). Eligibility gates are never blended into the score.
- "Assessment" is its own stage, separate from "Interview".
- Voice is the browser's own dictation into the text box. The app receives no audio.
- LinkedIn, Indeed and Glassdoor links are kept but never fetched.
