# Due diligence: revisions from v3

1. User explicitly defers Gemini API key until after initial deployment. Previous v3 incorrectly included Gemini runtime smoke testing as a deploy gate; v4 replaces this with a verified no-key state and a post-key checklist.
2. User says integrations are already connected. v4 verifies access once and avoids repeated permission questions, but never assumes authentication is equivalent to authorization. Human approval gates in tools/skills remain binding.
3. User's custom `new-app-from-reference` SKILL.md has explicit approval gates at brief, feature decisions, architecture, and release. The prompt must not instruct Claude to violate these gates; it instead records blockers and continues unrelated tasks.
4. Superpowers also uses approval checkpoints and TDD. It should own engineering discipline, not compete with replica skills for the same task.
5. 5-10 agents requested: high concurrency on shared files creates conflict and unnecessary token use. v4 defines default 4-5 active and max 10 total with disjoint ownership.
6. GitHub target verified public and empty as of inspection; avoid committing private candidate data.
7. Neon replaces DB, not storage/auth by itself; verify actual Neon Auth availability rather than assuming.
8. External deploy/permission prompts cannot be eliminated by a natural-language instruction; all unattended claims are conditional on already-authorized credentials and running session.
