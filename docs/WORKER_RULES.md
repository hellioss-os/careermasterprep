# Rules for every build worker

You are building one slice of MasterPrep Career, an original consulting-first career app, in your own git work tree.

Set up first:
1. `pwd` is your work tree. Run `git log --oneline -3`. Your history must contain the commit "Fix lint warnings in the foundation". If it does not: `git merge --ff-only claude/pensive-mccarthy-qjxjcq` (or `git reset --hard claude/pensive-mccarthy-qjxjcq` if your branch has no work of its own).
2. `cp /home/user/careermasterprep/.env.local .env.local` (git-ignored; never print, log or commit its contents) and `npm ci --prefer-offline --no-audit --no-fund`.
3. Read `docs/CONTRACTS.md` in full, then `docs/PRD.md`, then the files it names: `src/db/schema.ts`, `src/lib/domain/*`, `src/lib/action.ts`, `src/server/applications/core.ts`, `src/components/ui/*`, `src/components/use-action.ts`. Read `replica/decisions.md` for the UX decisions and `docs/REUSE_AUDIT.md` for rules worth following. The look: `src/app/page.tsx` and `src/app/(app)/layout.tsx`.

How to work:
- Test first for logic: write the failing test, watch it fail, make it pass. Do not write tests for trivial markup.
- Only edit files inside your slice. Coordinator-owned files are frozen. No new npm packages. No schema changes. If you need one of these, work around it and say so in the report.
- The database is a shared Neon development branch over HTTPS. Create throwaway users with the test helper and delete them after. Never run DDL, truncate, or touch rows you did not create.
- Four workers share this 4-core machine. Prefer `npx vitest run <your files>`, `npx tsc --noEmit` and `npx eslint <your files> --max-warnings 0`. Run `next build` only once or twice at the end.
- Look at your screens. Run `npx next dev -p <your port>` in the background, sign up a throwaway account through `/auth/sign-up` with Playwright (`require('playwright')` works from any folder; labels are "Full name", "Email", "Password", button "Create account"; use an address like `w-<slice>-<time>@example.com`; `/onboarding` may 404 because someone else builds it), create data through your own UI, and take screenshots at 1440x900 and 375x812 into your scratch folder (not the repository). Read the screenshots, fix what looks wrong or generic, and check there is no sideways scrolling at 375. Stop your server by its process id when done.
- Do not start other agents. Do not push. Do not touch other branches or Vercel/Neon settings.
- No AI model names or ids in code, comments, commits or docs.
- Comments only where the reason is not obvious from the code. No filler.

Finish: `npx tsc --noEmit`, eslint on your files, your tests, and one `npx next build` all pass. Commit in your work tree with a clear message ending with exactly these two lines:
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01UAeg1qBs22EbdBZNAUTuEi

Final report, short: branch name and commit, files added, what works (with the test counts you actually saw), what is missing or weak, anything you needed from a frozen file, and any bug you found in the foundation. Do not claim anything you did not run.
