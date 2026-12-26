# MasterPrep — project operating instructions

Read `MASTER_PROMPT.md` once at kickoff. Source of truth: `docs/PRD.md`, `docs/ARCHITECTURE.md`, `docs/ACCEPTANCE.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`, `docs/BLOCKERS.md`.

Goal: consulting-first career-preparation PWA; Next.js/TypeScript, Neon Postgres/Drizzle, existing authorized auth and private storage, Vercel. Gemini API key deliberately **absent until after first deployment**. Do not ask for Gemini credentials; implement a typed provider boundary and honest demo/unconfigured states. Never claim AI ran if it did not.

Installed skills already exist: `superpowers`, `replica-*`, and `new-app-from-reference`. **Do not reinstall, copy, or execute all skills indiscriminately.** Inspect installed entrypoints and use each for its specific purpose. The user supplied the product brief and authorizes moving through routine design/implementation checkpoints autonomously for this sprint; document decisions. If a skill mandates a live user approval, respect that gate or mark it blocked and continue unrelated work. Never pretend approval occurred.

Agent coordinator owns root configuration, DB schema contracts, merge/integration. Workers own disjoint directories/worktrees. Use 3-5 parallel agents by default, scale to 7 only for independent tasks; cap at 10 including coordinator. Don't spawn agents to reach a number. Superpowers drives planning/TDD/review; new-app-from-reference drives original-product reference mapping; replica skills are selective utilities, not a mandate to clone.

No passwords or secrets in code or logs. No fabricated jobs, achievements, case provenance, email sync, deployment status, or test results. No automated LinkedIn application bot. No force pushes, destructive DB resets, paid-plan upgrades, or unauthorized resource creation. No production data changes without verified target and reversible migrations.

Work continuously on unblocked tasks. Log blockers and proceed. Report real status, test output, commit IDs, deployment URL only if verified. Preserve handoff at `docs/PROGRESS.md` and, if using reference skill, `replica/handoff.md`.
