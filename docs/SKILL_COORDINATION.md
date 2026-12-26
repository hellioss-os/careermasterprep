# Skill coordination and conflict resolution

Installed skills are already imported. Do not install again or commit their source.

- **Superpowers** (obra/superpowers): use for brainstorming/plan, task decomposition, TDD, systematic debugging, and review. Its ordinary approval checkpoints are satisfied by the user's explicit authorization to proceed on routine product decisions *where compatible with the skill's instructions*. If the actual installed skill requires direct live approval, do not bypass: log `BLOCKED_APPROVAL` and work on independent tasks.
- **new-app-from-reference** (user-supplied SKILL.md inspected): use to transform reference evidence into an original app. It requires `replica/brief.md`, `replica/handoff.md`, reference research, decision tables, and approvals at stages 1/4/5/10. Respect mandatory approvals if they cannot be satisfied from explicit prior user choices; do not invent approvals. For unattended operation, use it for reconnaissance and documentation, then implement unblocked tasks under the PRD. Avoid using its release stage if it requires the user to say go.
- **Replica skills**: selectively invoke recon/architect/design/test/brand where they add value. Do not run replica launch/deploy just because they are present. No cloning proprietary designs/assets.

## Design authority
User brief > finalized PRD and acceptance criteria > architecture decision records > reference observations. Reference screenshots are evidence, not a mandate to copy. Sonara/LinkedIn are public UX inspirations; CaseCoach/Stimuler are learning-flow references.

## Concurrency protocol
Coordinator locks shared files (`package.json`, lockfile, `src/app/layout.tsx`, global CSS, auth, Drizzle schema, env examples). Workers use separate worktrees, separate routes/components, and explicit interfaces. Coordinator merges one at a time and runs tests. Default 4 agents plus coordinator, peak 7-8 total only when truly independent. Avoid expensive parallel Opus calls for trivial tasks.
