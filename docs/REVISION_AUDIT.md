# V5 revision audit, 26 December 2026

Inspected: the live site, its health and error log (no runtime errors), the code at `ff22407`, both databases and the tests. Production holds one real account, so every change to it is additive.

| Area | Today | Target | Gap |
| --- | --- | --- | --- |
| Job discovery | Jobs arrive only when the person adds them | A list of real, dated, linked vacancies that fits the person | No source is read. **Main failure.** |
| Sponsorship | Three-way reading of one posting, shown as a gate | Six states with evidence, source, date and country | No evidence store, no official links, no country goals |
| Applicant profile | Roles, places, languages, right to work | plus nationality, target countries, years of experience | Three fields |
| Preparation | One job at a time, by hand | Select several, prepare all, review, then send yourself | No queue |
| CV templates | One plain layout | One-page and two-page layouts matching the references | Two templates, inline bold, page checks |
| CV history | Last saved state only | Every saved state, restore | Revisions |
| Tracker | 8 stages | adds Prepared and Screening | Two stages |
| Gemini setup | Instructions in a document | Steps and official links in Settings | Screen |
| Interview, assessments | Work, tested | Keep; link to the application | Links only |

Kept as they are: sign-in, storage, truth check, fit engine, tracker, messages, practice, tests. Nothing is rewritten.
