# Release report, v5, 27 December 2026

**Live and tested: https://careermasterprep.vercel.app**

| | |
| --- | --- |
| Code | `hellioss-os/careermasterprep`, branch `claude/pensive-mccarthy-qjxjcq`, commit `11e2eb1`. No pull request, because `main` does not exist yet. |
| Vercel | team Hellioss, project `careermasterprep` |
| Neon | the owner's (Daffa) account, project `careermasterprep`. A snapshot `before-v5` was taken first and expires on 10 January 2027. The migration only adds. |
| Existing account | kept, with its data |

## Test results
| Check | Result |
| --- | --- |
| Type check and lint | clean |
| Unit tests | 997 passed |
| Database tests on the Neon `dev` branch | 123 passed |
| Browser tests on a production build | 22 passed, plus 3 set-up and clean-up steps |
| Live smoke test (`scripts/smoke.mjs`) | 18 of 18 passed |
| Vercel runtime errors in the last 24 hours | none |
| Secrets or private CV content in the repository | none found |

## What is new
- **Discover:** vacancies from 74 public boards of 73 employers, read once a day. Stated sponsorship first, then roles open to the person, then unverified ones, then those that rule the person out, each with its reason.
- **Sponsorship evidence:** exact words, link, date and country. The UK register makes a role "Possible, not verified", never more.
- **Two CV layouts** rebuilt from the owner's references, tailoring per job, every saved version kept, and a check that nothing is cut without a word.
- **Prepare several applications:** a CV and an optional cover letter for each, reviewed and approved by the person, who then applies on the employer's page.
- **Tracker** with Prepared and Screening. **Gemini set-up steps** in Settings.

## What the vacancies say
On 26 December the test database held 1,236 open vacancies:

| Sponsorship | Vacancies |
| --- | --- |
| Stated | 4 |
| Possible, not verified | 221 |
| Asks for work rights or citizenship | 107 |
| Refused | 55 |
| Not stated, or not clear | 849 |

## Independent review
A reviewer who had not written the code found 17 faults before release. All are fixed, with tests. The worst were a CV that could open with another person's contact details or with claims no fact supports, vacancies in
other languages that ruled the person out but read "not stated", and vacancies the employer had closed that could still be prepared. It found no way to reach another person's data and no way to mark an application as sent for them.

## Known limits
- Large consulting firms (McKinsey, BCG, Bain, Kearney, Deloitte, EY, KPMG, PwC, Accenture) have no public feed. LinkedIn, Indeed, Glassdoor, Glints and JobStreet are not read. Add those jobs by link or text.
- Sponsorship is read by rules. 21 lines were too unclear and are shown to the person as they are. A saved job keeps the evidence of the day it was saved.
- The truth check and the ranking work on words. They can miss a claim or a match that is worded unusually.
- Links behind words in an uploaded PDF, such as "portfolio", are not carried over.
- The daily run is set up but its first scheduled start has not been seen yet. The same address was called by hand and worked.
- Not verified, and open items: `docs/BLOCKERS.md`.

---

# Earlier release, 26 December 2026

**Live and tested: https://careermasterprep.vercel.app**

| | |
| --- | --- |
| Code | `hellioss-os/careermasterprep`, branch `claude/pensive-mccarthy-qjxjcq`, commit `d121c1e`. No pull request, because `main` does not exist yet. |
| Vercel | team Hellioss, project `careermasterprep`, new because this repository had none. Region Singapore. |
| Neon | the owner's (Daffa) account, project `careermasterprep`, Singapore. `main` branch is production, `dev` is for work and tests. |
| Data in production | none. The smoke test deleted its account. |

## Test results
| Check | Result |
| --- | --- |
| Type check and lint | clean |
| Unit tests | 567 passed |
| Integration tests on the Neon `dev` branch | 78 passed |
| Browser tests on a production build | 17 passed, plus 3 set-up and clean-up steps |
| Live smoke test (`scripts/smoke.mjs`) | 15 of 15 passed |
| Accessibility (axe, WCAG 2.2 AA) | no violations on 11 main screens and 5 public pages, at desktop size |
| Phone width, 375 px | no sideways scrolling on 14 screens |
| Secrets in the repository, its history and live scripts | none found |
| Vercel runtime errors in the last 24 hours | none |
| `npm audit` | 4 moderate, all in `drizzle-kit`, a development tool that does not run in the app |

## What is done
**P0, all of it:** sign-up, sign-in and password reset request; preferences; career facts; job import by link, text or hand; eligibility and fit with evidence; applications with stages, deadlines and
history; dashboard; private CV upload and download; deployment.

**P1, done:** CV versions with a truth check that blocks export; PDF and DOCX export; editing an uploaded DOCX in place; stage suggestions from pasted messages; one original case and one behavioural
interview with feedback; two question sets; the AI adapter, tested against a stand-in.

**P1, not done:** Gmail sync (needs a Google OAuth app).

**P2, not started:** more cases, live voice, salary data, scheduled monitoring, analytics.

## Independent review
A separate reviewer read the source and found no way to reach another person's data. It did find real faults, now fixed with tests:
- eligibility shown as "Met" when the posting said otherwise
- today's date recorded as the submission date
- an old edit form saving over newer changes
- small inputs that could block the server for over a minute
- files that could outlive a deleted account

Testing also found that a click before the page script loaded could put the sign-in password in the address. That is fixed, and a lint rule stops it coming back.

## Known limits
- Rules read English and basic Indonesian. Unusual wording is missed, and the screens say what they cannot judge.
- No real Gemini model has answered yet.
- PDF export has no Chinese, Japanese or Korean characters. DOCX does.
- Vercel's free plan is for non-commercial use.
- Three empty test accounts remain on the `dev` branch. Production has none.
- Not verified, and open items: `docs/BLOCKERS.md`.

## Next steps for the owner
1. Create an account on the live site and add the sample data in Settings to look around.
2. Decide on a `main` branch (`docs/BLOCKERS.md`, item 1).
3. Add the Gemini key (`docs/NO_KEY_AND_POST_KEY.md`).

## Usage
The session's usage counter did not update during the build, so no cost is stated here. Check it in the Claude account.
