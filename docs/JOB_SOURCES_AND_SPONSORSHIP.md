# Job sources and international mobility — implementation notes

Source priority: employer ATS feeds and official careers pages (Greenhouse, Lever, Ashby, etc. where public/authorized), permitted aggregators, user-imported job URLs, then optional portal connectors where allowed. LinkedIn, Glints, JobStreet, Indeed, and Glassdoor may restrict automation; no bypassing logins, CAPTCHAs, or bot controls. Maintain adapter capability registry and diagnostics per source; show unavailable sources rather than claiming comprehensive coverage.

For each job store: original URL, source name, source job ID, company, role, location, date seen, date posted if verifiable, text snapshot, eligibility requirements, work-authorization text, sponsorship evidence, confidence, expiration/last checked, and dedupe key. Track provenance per extracted claim.

Sponsorship: never equate company sponsor registration with a particular vacancy offering sponsorship. For UK check current official licensed sponsor register plus actual vacancy; Singapore check official MOM Employment Pass criteria and vacancy constraints; EU/Australia country-specific official immigration sites. All visa rules change; links and timestamps required. For an Indonesian applicant, nationality, graduation date, experience, work authorization and country preferences are separate profile fields. Flag uncertain roles for review.

Batch preparation: prepared != submitted. User-approved queue can generate tailored CV, cover letter and answers, then open application URL for manual completion. Official provider submission only with explicit authorization and API support; maintain audit logs and prevent duplicate submissions.

# What is built

| Source | How | State |
| --- | --- | --- |
| Greenhouse, SmartRecruiters, Ashby, Lever | 74 employers' public feeds | Works, read daily |
| Employers' own sites | `robots.txt`, sitemap, then the `JobPosting` data of single pages | Works for the sites in `src/content/sources/careers.ts`. Others are named in `docs/DISCOVERY_ARCHITECTURE.md` with the reason. |
| Workday | the same, on the employer's Workday address | Works, in part where a sitemap stops at 100 vacancies |
| LinkedIn | search index only | In part. A title, a place, a link and a short excerpt. Never checked with the employer unless its own page is found. |
| JobStreet, Glints, Glassdoor | search index only | In part, and few |
| Indeed | none | Not integrated. The search index does not name the employer. |
| SEEK Australia, JobsDB | none | Not integrated |
| Arbeitnow | feed | Built and tested, off until the owner has its permission |

- No page of LinkedIn, Indeed, Glassdoor, Glints, JobStreet, SEEK or JobsDB is ever requested. Their terms or their `robots.txt` do not allow it.
- A source that fails is shown as failing, and its vacancies are not closed. After 21 days without a successful reading they are no longer recommended.

## How sponsorship is read
| Shown as | When |
| --- | --- |
| Confirmed sponsorship | Plain words of the vacancy: "Available for Work Visa Sponsorship? Yes", "will provide a skilled worker visa for successful applicants" |
| Potential sponsorship, unverified | The employer is on the UK register of licensed sponsors, by an exact name chosen by hand. This is never a promise. |
| No sponsorship | The vacancy refuses it |
| Existing work authorization required | Citizenship, residence, a security clearance or an existing right to work |
| Unknown | Everything else, including empty answers and lines the app cannot read for certain. Those lines are shown. |

- Every reading keeps the exact words, the link, the date and the country.
- Lines about other posts, remote work, travel or non-discrimination rule nobody out.
- Official visa pages are in `src/content/mobility/`, with the date each was read. Two Australian pages gave only their title and summary.
