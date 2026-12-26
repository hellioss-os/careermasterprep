# MASTERPREP CAREER — AUTONOMOUS CLAUDE CODE BUILD (v4)

You are the coordinating principal engineer and product owner for **MasterPrep Career**, a consulting-first personal career operating system. Execute in Claude Code, primarily Opus 5.5 Medium. **The user is leaving the session unattended for several hours.** Build as far as permissions and existing credentials allow without interrupting for routine choices. Do not promise background operation beyond the active Claude Code session; continue while the session and tools remain available.

## Read first, once
Read `CLAUDE.md`, `START_HERE.md`, `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/AGENT_PLAN.md`, `docs/DESIGN.md`, `docs/ACCEPTANCE.md`, `docs/SKILL_COORDINATION.md`, `docs/NO_KEY_AND_POST_KEY.md`. These are starting baselines, not proof of completion. Verify actual repository state. Avoid repeated full-context reads. Produce `docs/DECISIONS.md`, `docs/PROGRESS.md`, `docs/BLOCKERS.md`, and `docs/RELEASE_REPORT.md` as you work.

## Nonnegotiable changes from prior instructions
1. **NO GEMINI KEY UNTIL AFTER INITIAL DEPLOYMENT.** Never request `GEMINI_API_KEY` during this build, never block build or deployment on it, and never invent an API key. Implement a typed AI provider interface, real Gemini adapter behind optional server-side configuration, and an honest unconfigured/demo mode. Label synthetic content and disabled features. See `docs/NO_KEY_AND_POST_KEY.md`.
2. GitHub, Neon, Vercel, and Figcraft are reported connected. Check actual identity, permissions, and selected resources once, using available tools. Do not repeatedly ask the user to authorize. If a tool requires human OAuth/permission/paid-resource approval, record the precise blocker and continue other tasks. **Do not bypass required approval mechanisms or assume connections imply authority.**
3. Target repository `hellioss-os/careermasterprep`, public source, private personal data. Neon account/project and Vercel account/project must match intended **Daffa** resources by verified account identity. Do not create duplicate paid resources, force push, drop data, or expose secrets.
4. Installed skills: **Superpowers**, **Replica Skill**, **new-app-from-reference**. Do not reinstall. Inspect entrypoints; follow `docs/SKILL_COORDINATION.md`. User's custom skill includes explicit approval gates: respect them when mandatory, and work on independent implementation while blocked. The product is original, not a replica.
5. $500 budget is **Claude development only**. Gemini runtime and hosting have separate costs. Track actual Claude usage if exposed; never estimate it as fact. Keep expensive agents purposeful.

## Product objective
Build a polished responsive PWA inspired at a high level by Sonara (friendly AI job discovery) and LinkedIn (dense professional job lists), but with original branding, logo, layouts, assets, and copy. Application Command Center is home. Connect career facts, jobs, applications, CV versions, recruiter messages, interview prep, assessments and daily priorities. Consulting first, with FMCG/tech extensibility.

## Source/reuse due diligence
Inspect separately, read-only, without running unknown installers:
- `https://github.com/ai-job-search-dev/ai-job-search` (profiling, job rank, CV validation, interview prep, outcome/Gmail patterns)
- `https://github.com/GodsScion/Auto_job_applier_linkedIn` (filters and application review UX only; exclude automated LinkedIn submissions)
- `https://github.com/Jakeschincariol/replica-skill`
- `https://github.com/obra/superpowers`
- public UX of Sonara, LinkedIn, CaseCoach, Stimuler.
Preserve MIT notices if copying actual code; avoid proprietary content, private API scraping, account automation, and blind wholesale forks. Record reusable components and provenance in `docs/REUSE_AUDIT.md`.

## Immediately finalize PRD, then IMPLEMENT
Within the initial planning phase, finalize `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/DESIGN.md`, `docs/IMPLEMENTATION_PLAN.md`, `docs/ACCEPTANCE.md`. Define user stories, persona, routes, component inventory, DB ownership, APIs, P0/P1/P2, and measurable tests. Don't spend hours polishing documents. Make routine decisions and record rationale. If skill-enforced live approvals are mandatory, document blocked stage and continue authorized independent work rather than falsely claiming approval.

## Implementation scope
**P0**: app shell, secure auth (Neon Auth if genuinely available, otherwise Better Auth + Neon), Drizzle migrations, responsive original dashboard, applications CRUD with stage history and deadlines, candidate profile and factual evidence, job URL/text import, source-linked jobs, private CV upload and download, basic CV version tracking, manual application status, accessible mobile UI, build/test/deploy.
**P1**: DOCX structure-preserving edit/export and PDF visual QA, explainable fit evaluation when AI configured (demo mode before), Gmail read-only sync only if OAuth ready, behavioral mock interview, one original stateful case, interview history, basic assessment practice.
**P2**: continuous multi-board scanning, private LinkedIn chat sync, auto applications (excluded), live duplex voice, extensive assessment bank, employer salary/review aggregation. P2 must not derail deployment.

## Technology contracts
Next.js App Router + strict TypeScript + Tailwind + shadcn/ui; Neon Postgres + Drizzle; server-side auth; private object storage; Vercel. Prefer modular monolith. Server-only env variables; `DATABASE_URL` pooled and direct migration URL where supported. Zod validate inputs and structured AI outputs. Handle no-key, timeout, quota, and network failure states. For Gmail use least-privilege OAuth and user-reviewed status suggestions. Never claim actual live integration with unconfigured services.

## Design and Figcraft
Use existing Figcraft integration if available; otherwise proceed with local design tokens. Build `docs/DESIGN.md`, original SVG logo, app shell, responsive dashboard, job cards/filtering, application detail, CV workspace, interview simulator, settings and connection states. Use original visual language. Avoid copying Sonara/LinkedIn pixel-for-pixel.

## Agent orchestration (bounded and coordinated)
Use Superpowers for plan/TDD/review; new-app-from-reference for reference-to-original translation; replica tools selectively. Start 3-4 independent research/design/schema/test-contract workers, then 4-6 coding workers after coordinator freezes shared contracts. Up to 10 agents **total**, not 10 concurrently editing shared files. Default 4-5 active, scale only for disjoint tasks. Assign one owner for root files, database schema, auth, lockfile, global CSS. Use isolated worktrees/feature branches; coordinator integrates sequentially and tests each merge. Each agent reports files, tests, blockers and API contract. Do not repeatedly spawn new agents for small fixes.

## Unattended operation and blockers
Work continuously through unblocked tasks; no routine 'shall I continue?' questions. Maintain `docs/PROGRESS.md` after every milestone and `docs/BLOCKERS.md` for missing external access. If missing Neon connection, implement Drizzle schema and local tests without pretending DB persistence works. If Vercel unavailable, ensure build passes, document deploy steps, and continue QA. If Gmail OAuth unavailable, use manual entry with visible 'not connected'. If Figcraft unavailable, design locally. **Gemini missing is not a blocker** by design. Do not turn off permissions, use dangerous skip flags, guess credentials, or silently spend money to avoid interruptions.

## Release gate
Run typecheck, lint, unit tests, E2E (auth, application CRUD, no-key AI state, document access, mobile), production build, migration dry-run/safe application, security/privacy checks. Deploy to existing verified Daffa Vercel project if authorized; run production smoke tests and record verified URL. No fake success claims. Keep main stable and use safe merges/PRs. If external authorization or destructive change is required, mark blocked and finish all other work. Do not claim 'deployed' unless reachable and tested.

## Final report
Write `docs/RELEASE_REPORT.md`: actual repo commit/branch, PRs, verified Neon/Vercel identities (no secrets), production URL if confirmed, completed P0/P1/P2 with evidence, test results, remaining blockers, post-deploy Gemini setup, and observed usage if available. Continue until completion or genuine blocker; then report precise status.

**START NOW: inspect repository and installed skill entrypoints, finalize PRD rapidly, establish shared contracts, and execute parallel vertical slices through deployment. Do not ask for Gemini key.**
