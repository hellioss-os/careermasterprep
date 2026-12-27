# Shared contracts

Frozen by the coordinator. Workers build on these and do not change them. If one blocks you, say so in
your report and work around it inside your own folder.

## Owned by the coordinator
`package.json`, lockfile, config files, `src/db/**`, `drizzle/**`, `src/proxy.ts`, `src/lib/{action,errors,env,utils,dates}.ts`,
`src/lib/{ai,auth,storage,domain}/**`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/(app)/{layout,loading,error}.tsx`,
`src/components/ui/**`, `src/components/shell/**`, `src/server/applications/core.ts`, `src/server/facts/queries.ts`,
`tests/integration/helpers.ts`.

## Security rules (a slice that breaks one is not merged)
1. Every page calls `requireUser()`. Every server action is made with `userAction(schema, handler)`. Every route handler calls
   `getUser()` and answers 401 without a user. The proxy is not an access check.
2. Every query on a user table has `eq(table.userId, user.id)`, updates and deletes included. A record that belongs to someone else
   looks exactly like one that does not exist: `notFound()`, 404, or `UserError("That … no longer exists.")`.
3. An id that arrives from the browser and is stored as a foreign key (`jobId`, `cvVersionId`, `applicationId`, `factIds`) is first
   checked to belong to the user.
4. Text from job posts, CVs, emails and AI is data. Render it as text. No `dangerouslySetInnerHTML`.
5. No personal content, tokens or keys in logs, URLs or error messages.
6. `server-only` at the top of every server module.

## Honesty rules
1. Nothing invented. A value the source does not give is `null` and shown as "Not stated".
2. Every score, assessment and suggestion shows `<EngineBadge engine=… model=… />`: `rules` (computed by our code from real records),
   `ai` (a model really answered) or `demo` (fixed made-up example). Never show `demo` output next to real records as if it were about them.
3. Call AI only through `runAI(user.id, "feature", (ai) => ai.method(...))`. It returns `ok`, `unconfigured`, `limited` or `failed`;
   show `message` for the last three. The rest of the page must work in all of them. There is no key today.
4. Records with `isSample` show `<SampleBadge />` wherever they appear.
5. The app only suggests a stage change. The person confirms it.

## Data access
- `import { db, jobs, … } from "@/db"`. The driver is Neon over HTTPS: **no `db().transaction()`**. Use `db().batch([...])` (atomic) with
  ids made by `crypto.randomUUID()`, or one statement with a CTE as in `changeStage`.
- Each query is a network round trip. Run independent ones with `Promise.all`, and join rather than looping.
- Day-only values (`deadline`, `nextActionDue`, `postedOn`) are `YYYY-MM-DD` strings. Use `src/lib/dates.ts` and `user.profile.timeZone`.

## Where things go
- Pages: `src/app/(app)/<area>/`. Client components sit next to the page that uses them.
- Server actions: `src/server/<area>/actions.ts`, starting with `"use server"`, each export `export const doThing = userAction(schema, async function doThing(input, user) {…})`.
  End a change with `revalidatePath`. Reads: `src/server/<area>/queries.ts`. A schema must live outside a `"use server"` file.
- Pure logic with no database or React: `src/lib/<area>/`. This is where the unit tests go.
- Tests: `tests/unit/<area>-*.test.ts`, `tests/integration/<area>-*.test.ts`. Integration tests use `createTestUser()` from `helpers.ts`, always
  include a second user who must get nothing, and clean up in `afterAll`.

## UI
- Compose `PageHeader`, `Exhibit`, `EmptyState`, `Notice` (`@/components/ui/page`), `Button` (`asChild` + `Link`, `pending`), `Field` with `Input`,
  `Textarea`, `Select` (`@/components/ui/field`), `Badge`, `SampleBadge`, `EngineBadge` (`@/components/ui/badge`), `Dialog…` (`@/components/ui/dialog`),
  `useAction` (`@/components/use-action`).
- **Action titles.** `PageHeader title` is one sentence saying what the person's data means now ("Two deadlines fall this week"), computed from real
  records with a sensible version for zero, one and many. Not a label like "Jobs". Set a plain label in `metadata.title`.
- **Exhibits have sources.** Pass `source` when a panel states facts: "8 applications you logged".
- Colours, type sizes, radii and spacing only from the theme: `text-xs sm base lg xl 2xl 3xl`, `rounded-sm md lg`, spacing steps
  0.5 1 1.5 2 2.5 3 3.5 4 5 6 7 8 10 12 16 20. No arbitrary colours. `font-title` only on titles.
- Sentence case. No ALL CAPS labels, no middle-dot joined strings, no arrows in button text, no em dashes, no emoji. A button says what it does, and the
  confirmation uses the same verb.
- Works at 375 px with no sideways scrolling: tables become lists. Touch targets are at least 44 px. Every control has a label. Empty, loading, error and
  very long text are designed, not left over.
- Lists are dense rows split by hairlines inside one `Exhibit`, not a grid of cards.

## Routes and links between areas
| Route | Owner |
| --- | --- |
| `/dashboard`, `/applications`, `/applications/new`, `/applications/[id]` | Tracker |
| `/jobs`, `/jobs/new`, `/jobs/[id]` | Jobs |
| `/cv`, `/cv/[id]`, `/api/documents`, `/api/documents/[id]`, `/api/cv/[id]/export` | CV |
| `/interview`, `/interview/[sessionId]`, `/assessments`, `/assessments/[attemptId]` | Practice |
| `/onboarding`, `/profile`, `/settings`, `/settings/integrations` | Coordinator |

- Start an application from a job: call `createApplication(user.id, { jobId, company, roleTitle, … })`, then go to `/applications/[id]`.
- Practise for an application: `/interview?application=<id>`. Tailor a CV for a job: `/cv?job=<id>`. Facts found in a CV are inserted into `career_facts` as
  `status: "suggested"` with `sourceDocumentId` and `sourceQuote`; `/profile` is where the person confirms them.

# V5 additions
Frozen by the coordinator: `src/db/schema.ts`, `src/lib/domain/{mobility,discovery,preparation,stages}.ts`, `src/lib/ai/**`, and these signatures.

| Function | Owner | Used by |
| --- | --- | --- |
| `listRecommendations(user: CurrentUser, filters: RecommendationFilters): Promise<RecommendationPage>` in `src/server/discovery/queries.ts` | Discovery | Discover screen |
| `savePosting(userId, postingId): Promise<string>` (job id, same one when saved before) and `dismissPosting(userId, postingId)` in `src/server/discovery/core.ts` | Discovery | Discover screen, Preparation |
| `createTailoredCv(user, { jobId, name, template }): Promise<TailoredCv>` in `src/server/cv/tailor.ts` | CV | Preparation |
| `prepareSelection({ postingIds, jobIds, template, withCoverLetter })`, a server action returning `{ batchId }`, in `src/server/preparation/actions.ts` | Preparation | Discover screen, job list |

- **Private references.** `private/v5/` (git-ignored, in the main checkout at `/home/user/careermasterprep/private/v5/`) holds a real person's screenshot and the owner's own CV. Never copy text, names, numbers or images from them into code, tests,
  fixtures, comments, documents, commits, logs or reports. Tests use invented people. Look at them only to match layout and to check rendering locally.
- **Sources.** Only documented public feeds. No sign-in, no scraping of pages, no LinkedIn, Indeed, Glassdoor, Glints or JobStreet. A failed source is shown as failed.
- **Sponsorship.** `unknown` unless evidence says otherwise. An employer on an official register means `possible`, never `explicit`. Every claim carries its link, date and country.
- **Submitting.** The app opens the employer's page. Only the person sets `submitted`.
- **Stages.** `prepared` means the documents are approved. It is not `submitted`.
- **CV text.** Bullets and summaries may contain `**bold**`. Every check and every plain-text use strips the markers first.

# Discovery revision additions
Frozen by the coordinator: `src/db/schema.ts`, `drizzle/**`, `src/lib/domain/{discovery,mobility}.ts`, `src/lib/env.ts`, `vercel.json`. Read `docs/DISCOVERY_ARCHITECTURE.md` first.

| Function | Owner | Used by |
| --- | --- | --- |
| `readJobPage(html, url): JobPage \| null` in `src/lib/discovery/job-page.ts`, pure | Careers | Search, for results on employers' sites |
| `isAllowed(url, reader): Promise<boolean>` in `src/server/discovery/robots.ts` | Careers | everything that requests a page |
| `storeRow` and `closeMissing` from `refresh.ts`, shared by all layers | Careers | Search |
| `logSync(entry)` in `src/server/discovery/log.ts` | Careers | Search |
| `consolidate(ids?)` in `src/server/discovery/consolidate.ts` | Search | after every refresh |
| `listRecommendations`, `savePosting` with the new filters and fields | Search | Screens |
| `searchWider({ role, country })`, a server action in `src/server/discovery/actions.ts` | Search | Screens |

- A page is requested only when its site's `robots.txt` allows it and its host is not in `SEARCH_ONLY`.
- "Integrated" is said only of a source whose whole path has run against the live source.
- What a snippet does not say is unknown. Requirements, graduation and sponsorship from a snippet may confirm something, never rule something out.
