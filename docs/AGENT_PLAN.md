# Agent orchestration v4

Coordinator (always active): contracts, architecture, root config, DB schema approval, integration, CI, release.

Phase 1, parallel independent agents (3-4):
- Product/reuse audit: `docs/PRD.md`, `docs/REUSE_AUDIT.md` (no source edits).
- Design/Figcraft: `docs/DESIGN.md`, logo SVG and UI tokens proposal; do not edit global CSS before coordinator contract.
- Security/architecture reviewer: `docs/SECURITY.md`, auth/storage decision, migration risk assessment.
- QA planner: `docs/ACCEPTANCE.md`, synthetic fixtures, E2E test plan.

Coordinator freezes routes, database contracts, auth interface, package manager, design tokens.

Phase 2 independent agents (4-6 active):
- Auth + Neon + migrations (sole owner of auth and DB schema).
- Application tracker/dashboard (owns application routes/components).
- Career intelligence + CV workspace (owns job/CV routes and services).
- Interview + assessment (owns interview routes/services; no Gemini key required).
- QA (owns tests; read-only review of production code unless assigned).
- Gmail integration (only if OAuth already configured; otherwise create explicit disconnected state).

Deployment agent begins after CI and account verification; coordinator handles final merge. Never allow two agents to edit `package.json`, `drizzle` schema, global CSS, app root layout, or shared auth simultaneously. Default 4-5 active; 10 is a maximum not a goal. If resource/usage pressure rises, reduce to 2-3.
