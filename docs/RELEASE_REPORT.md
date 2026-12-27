# Release report, job discovery, 27 December 2026

**Live and tested: https://careermasterprep.vercel.app**

| | |
| --- | --- |
| Code | `hellioss-os/careermasterprep`, branch `claude/pensive-mccarthy-qjxjcq`, commit `f09214f`. No pull request, because `main` does not exist yet. |
| Vercel | team Hellioss, project `careermasterprep` |
| Neon | the owner's own account, project `careermasterprep`. Two migrations (`0002`, `0003`) that only add. The snapshot `before-v5` is kept until 10 January 2027. The free plan allows one, so no second one was taken. |
| Existing account | kept: 1 profile, 60 career facts, 1 document, 1 CV version, counted before and after |

## Vacancies on the live site
Counted on 27 December 2026 at 11:13 in Jakarta: **4,531 open vacancies of 154 companies.** Before this release there were 1,236.

| Where from | Records | Checked on the employer's own page or feed |
| --- | --- | --- |
| Employers' own sites | 3,123 | all |
| SmartRecruiters, Greenhouse, Ashby, Lever | 535, 378, 172, 151 | all |
| Workday | 151 | all |
| LinkedIn, through the search index | 21 | none, shown as unverified |
| Glints, through the search index | 2 | none, shown as unverified |
| JobStreet, Glassdoor, Indeed | 0 | |

| Sponsorship | Vacancies |
| --- | --- |
| Confirmed in the vacancy's own words | 18 |
| Potential, unverified | 352 |
| Existing work authorization required | 220 |
| No sponsorship | 85 |
| Unknown | 3,856 |

By country: Germany 876, United Kingdom 645, Singapore 340, Malaysia 334, Indonesia 307, France 307, Australia 167, and others. Among consulting firms: EY 458, Capgemini 446, Deloitte 363, PwC Germany and UK 187, BCG 116, Oliver Wyman 54, Roland Berger 42, Accenture 41,
Kearney 22.

The development site, where Workday set no such limit, had 6,008 open vacancies, 59 of them with confirmed sponsorship. JobStreet gave 5 there and Glassdoor 1.

## Sources
| Source | State | What was tested |
| --- | --- | --- |
| Greenhouse, SmartRecruiters, Ashby, Lever | **Works** | 74 employers' feeds, read on the live site |
| Employers' own sites | **Works** | Sitemap, then single pages. Among them BCG, Accenture, Deloitte (Southeast Asia, Australia), EY, PwC Germany and UK, Capgemini, Oliver Wyman, Unilever, Nestlé, Procter & Gamble |
| Workday | **In part** | The employer's own Workday address. Eight employers work: Kearney, FTI Consulting, RSM Australia, OCBC, Mizuho, Salesforce, Japfa and Kalbe. 40 employers on Workday's three largest systems, PwC's offices in Singapore, Indonesia and elsewhere among them, were read and checked on the development site, but Workday lets the live server's shared address read only a few pages before it says "slow down" (`docs/BLOCKERS.md`, item 10). |
| LinkedIn | **In part** | Through the search index: link, title, place and a short excerpt. No page of LinkedIn is opened. |
| JobStreet, Glints, Glassdoor | **In part, few** | The same. Most results are old, closed or do not name the employer, and those are left out. |
| Indeed | **Not supported** | The search index does not name the employer, and the site forbids programs. Links can be added by hand with the text. |
| SEEK Australia, JobsDB | **Not supported** | The same |
| McKinsey, Bain, L.E.K., Simon-Kucher, KPMG UK, DBS, J.P. Morgan and others | **Not supported** | They refuse programs, do not answer, or list no vacancies for programs. The full list with reasons is in `docs/DISCOVERY_ARCHITECTURE.md`. |

No platform is covered completely. The Jobs page says so, and shows the state of each source.

## Verification
| Check | Result |
| --- | --- |
| Type check and lint | clean |
| Unit tests | 1,261 passed |
| Database tests on the Neon `dev` branch | 155 passed |
| Browser tests on a production build, desktop and phone size | 30 passed |
| Live smoke test as a new person (`scripts/smoke.mjs`) | 19 of 19 passed |
| Random live vacancies compared with the employer's own page, one for each employer | 40 of 40 open, with the same title. An earlier sample gave 23 of 24, and one page did not answer in time. |
| Every "Confirmed sponsorship" on the live site compared with its page | 18 of 18, word for word |
| Vercel runtime errors since the release | none |
| Secrets or private CV content in the repository | none found |

## Independent review
A reviewer who had not written the code found 20 faults. All are fixed with tests, or decided and written down (`docs/DECISIONS.md`). The worst:
- PwC writes "Available for Work Visa Sponsorship? Yes" or "No", and neither was read.
- All of EY's vacancies in Singapore were thrown away because of how the address is written.
- About 56 vacancies were shown as asking for existing work rights, because of lines about other posts, remote work or non-discrimination.
- Different vacancies with one title were joined, so saving one could keep another one's text.
- One odd page could close an open vacancy for two months.

## Known limits
- **Stated sponsorship is rare.** Most vacancies say nothing, and those stay "Unknown". The label comes from the words of the vacancy only. Whether a person gets a visa is decided by the employer and the state.
- **Search results are not checked with the employer** until the employer's own page is found. Their fit is at most 80 of 100.
- **The first reading of the largest employers' sites is not finished.** About 1,400 pages wait, the least promising ones last. The daily runs go on with them.
- **Freshness:** a page is read again when the site says it changed, or after 21 days. In between, a vacancy counts as open while the employer's list still has it.
- **Rules read text by its words.** Lines they cannot settle are shown to the person as they are.
- **The search index needs a paid allowance for daily use.** The plan makes up to 15 searches a day, which is about 900 credits a month, and people's own searches come on top.
- **The first scheduled runs of the new layers** had not come yet when this was written. The same addresses were called by hand and worked.
- Not verified, and open items: `docs/BLOCKERS.md`.

---

# Release before, v5, 27 December 2026

**Live and tested: https://careermasterprep.vercel.app**

| | |
| --- | --- |
| Code | `hellioss-os/careermasterprep`, branch `claude/pensive-mccarthy-qjxjcq`, commit `11e2eb1`. No pull request, because `main` does not exist yet. |
| Vercel | team Hellioss, project `careermasterprep` |
| Neon | the owner's own account, project `careermasterprep`. A snapshot `before-v5` was taken first and expires on 10 January 2027. The migration only adds. |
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
- *Corrected on 27 December:* this report said that large consulting firms have no public source. That was wrong. They have no feed, but most publish their vacancies on their own sites in a form for programs. See the release above.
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
| Neon | the owner's own account, project `careermasterprep`, Singapore. `main` branch is production, `dev` is for work and tests. |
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
