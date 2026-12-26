# Implementation plan

| Step | What | Owner | Depends on |
| --- | --- | --- | --- |
| 1 | Research: licences and reusable ideas; public UX of four references | 2 research workers | |
| 2 | Foundation: schema, auth, storage, AI boundary, tokens, components, shell, shared contracts | coordinator | |
| 3a | Applications, messages, dashboard | worker | 2 |
| 3b | Job import, list, eligibility and fit | worker | 2 |
| 3c | Documents, CV versions, truth check, export, DOCX editing | worker | 2 |
| 3d | Interview practice, assessments | worker | 2 |
| 3e | Onboarding, career facts, settings, export and deletion | coordinator | 2 |
| 4 | Merge one slice at a time, run all tests after each | coordinator | 3 |
| 5 | Browser tests, accessibility, phone width, security review, fixes | coordinator | 4 |
| 6 | Production database branch, deploy, smoke test, report | coordinator | 5 |

Each slice works in its own work tree and folders. Shared files change only through the coordinator (`docs/CONTRACTS.md`). Logic is written test first.

After release: Gemini key and model, Gmail read-only sync (needs a Google OAuth app), email verification with a proper sender, more cases.
