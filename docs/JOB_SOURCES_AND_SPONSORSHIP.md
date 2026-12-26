# Job sources and international mobility — implementation notes

Source priority: employer ATS feeds and official careers pages (Greenhouse, Lever, Ashby, etc. where public/authorized), permitted aggregators, user-imported job URLs, then optional portal connectors where allowed. LinkedIn, Glints, JobStreet, Indeed, and Glassdoor may restrict automation; no bypassing logins, CAPTCHAs, or bot controls. Maintain adapter capability registry and diagnostics per source; show unavailable sources rather than claiming comprehensive coverage.

For each job store: original URL, source name, source job ID, company, role, location, date seen, date posted if verifiable, text snapshot, eligibility requirements, work-authorization text, sponsorship evidence, confidence, expiration/last checked, and dedupe key. Track provenance per extracted claim.

Sponsorship: never equate company sponsor registration with a particular vacancy offering sponsorship. For UK check current official licensed sponsor register plus actual vacancy; Singapore check official MOM Employment Pass criteria and vacancy constraints; EU/Australia country-specific official immigration sites. All visa rules change; links and timestamps required. For an Indonesian applicant, nationality, graduation date, experience, work authorization and country preferences are separate profile fields. Flag uncertain roles for review.

Batch preparation: prepared != submitted. User-approved queue can generate tailored CV, cover letter and answers, then open application URL for manual completion. Official provider submission only with explicit authorization and API support; maintain audit logs and prevent duplicate submissions.
