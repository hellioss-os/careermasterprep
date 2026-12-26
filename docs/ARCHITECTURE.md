# Architecture

One Next.js application (App Router, strict TypeScript) on Vercel, with Neon for database, sign-in and files.

```
Browser ── pages, server actions, route handlers (Vercel, Singapore)
              ├── Neon Postgres over HTTPS (Drizzle)
              ├── Neon Auth (managed Better Auth), proxied at /api/auth
              ├── Neon Object Storage, private bucket, S3 API
              └── Gemini adapter, off until a key and model are set
```

## Choices
| Part | Choice | Why |
| --- | --- | --- |
| Sign-in | Neon Auth | Available on this project. No password handling or mail server of our own. |
| Files | Neon Object Storage | Available in this region. One provider, private by default, and it branches with the database. |
| Database driver | Neon over HTTPS | No connection to keep alive between serverless requests. Costs interactive transactions, so writes that belong together use `batch` or a single statement. |
| Region | Singapore for both | Close to the users and to each other. |
| Fit, truth, message and interview logic | Pure functions in `src/lib` | Testable without a database, useful without AI. |
| Case and question content | Files in `src/content` | Reviewed in git and tested for arithmetic. A database table would add a way for it to drift. |
| Background work | None | Everything is started by the person. A queue comes when something needs it. |

## Layers
- `src/app`: pages and route handlers. They check the user, read through `queries`, and render.
- `src/server/<area>`: `queries.ts` and `actions.ts`. The only code that talks to the database. Every call takes the user.
- `src/lib/<area>`: pure logic. `src/lib/domain` holds the types and schemas shared between areas.
- `src/lib/ai`: `AIProvider` interface, the Gemini adapter, and `runAI`, the single way in. It checks configuration and the daily limit,
  records the outcome without content, and returns a result the page must handle.
- `src/components/ui`: the component kit, in the shadcn/ui style on Radix primitives.

## Environments
| | Database, auth and files | Used by |
| --- | --- | --- |
| Development | Neon branch `dev` | local work, integration and browser tests |
| Production | Neon branch `main` | Vercel production |

Vercel previews have no database credentials, so a preview cannot reach production data. Give them their own Neon branch when previews are needed.

## Failure behaviour
The page says what failed and that nothing was saved. AI failures never block the rest of a page. File storage can be missing without affecting anything but files.
`/api/health` reports database, storage and AI configuration, and nothing else.
