# MasterPrep Career

A consulting-first workspace for job applications: jobs, eligibility and fit, truthful CVs, deadlines, recruiter messages, and case and behavioural practice.

Live: https://careermasterprep.vercel.app

- Vacancies come from employers' own public feeds, each with its date and link. Sponsorship is claimed only with evidence.
- Every score shows what it rests on, and every value a posting does not state says "Not stated".
- A CV can be exported only when each line has a confirmed career fact behind it.
- It never applies for you, and never signs in to or reads LinkedIn, Indeed or Glassdoor.
- No AI is connected yet. What works today runs on fixed rules and says so.

## Run it
Needs Node 22 and a Neon project with Auth and Object Storage.

```bash
npm ci
```
```bash
cp .env.example .env.local
```
Fill in `.env.local`, then apply the migrations. `--expect` is part of the host name in your database URL.
```bash
npm run db:migrate -- --expect <host>
```
```bash
npm run dev
```

## Check it
```bash
npm run typecheck && npm run lint && npm test
```
```bash
npm run build && npm run test:e2e
```
```bash
node scripts/smoke.mjs https://careermasterprep.vercel.app
```
Integration and browser tests use the database in `.env.local`. Point it at a development branch, never at production. They remove what they create.

## Documents
[Product](docs/PRD.md) | [Architecture](docs/ARCHITECTURE.md) | [Database](docs/DATABASE.md) | [Security](docs/SECURITY.md) | [Design](docs/DESIGN.md) | [Decisions](docs/DECISIONS.md) |
[Adding the AI key](docs/NO_KEY_AND_POST_KEY.md) | [Release report](docs/RELEASE_REPORT.md) | [Open items](docs/BLOCKERS.md)

This repository is public. Do not commit CVs, messages, keys or other personal data.
