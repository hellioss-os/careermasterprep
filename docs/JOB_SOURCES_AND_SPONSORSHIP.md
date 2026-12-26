# Job sources and international mobility — implementation notes

Source priority: employer ATS feeds and official careers pages (Greenhouse, Lever, Ashby, etc. where public/authorized), permitted aggregators, user-imported job URLs, then optional portal connectors where allowed. LinkedIn, Glints, JobStreet, Indeed, and Glassdoor may restrict automation; no bypassing logins, CAPTCHAs, or bot controls. Maintain adapter capability registry and diagnostics per source; show unavailable sources rather than claiming comprehensive coverage.

For each job store: original URL, source name, source job ID, company, role, location, date seen, date posted if verifiable, text snapshot, eligibility requirements, work-authorization text, sponsorship evidence, confidence, expiration/last checked, and dedupe key. Track provenance per extracted claim.

Sponsorship: never equate company sponsor registration with a particular vacancy offering sponsorship. For UK check current official licensed sponsor register plus actual vacancy; Singapore check official MOM Employment Pass criteria and vacancy constraints; EU/Australia country-specific official immigration sites. All visa rules change; links and timestamps required. For an Indonesian applicant, nationality, graduation date, experience, work authorization and country preferences are separate profile fields. Flag uncertain roles for review.

Batch preparation: prepared != submitted. User-approved queue can generate tailored CV, cover letter and answers, then open application URL for manual completion. Official provider submission only with explicit authorization and API support; maintain audit logs and prevent duplicate submissions.

# What is built

| Source | Boards | State |
| --- | --- | --- |
| Greenhouse | 34 | Read daily once deployed |
| SmartRecruiters | 18 | Read daily once deployed |
| Ashby | 12 | Read daily once deployed |
| Lever | 10 | Read daily once deployed |
| Arbeitnow | 0 | Built and tested, off until the owner has its permission |
| LinkedIn, Indeed, Glassdoor, Glints, JobStreet | none | Not read. Add a job by link or text. |
| Workday and employers' own systems | none | No public feed. This is where most large consulting firms are: McKinsey, BCG, Bain, Kearney, Deloitte, EY, KPMG, PwC, Accenture. |

- Boards are listed in `src/content/sources/boards.ts`. Each was read successfully before it was added.
- A daily run reads all of them (`/api/cron/refresh`). "Check for new roles" reads the few that were read longest ago, at most every 10 minutes.
- A failed board is shown as failed, and its vacancies are not closed. After 21 days without a successful reading they are no longer recommended.
- UK employers are matched to the official register only by an exact name chosen by hand, so a similar name is never enough.
- Official visa pages are in `src/content/mobility/`, with the date each was read. Two Australian pages gave only their title and summary.
