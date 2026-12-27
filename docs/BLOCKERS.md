# Blockers and open items

| # | Item | Needs | Effect today |
| --- | --- | --- | --- |
| 1 | **No `main` branch.** The session may only push to `claude/pensive-mccarthy-qjxjcq`, which became the default branch and is what Vercel deploys to production. | The owner's go to create `main`, make it the default, and use pull requests | Works, but every push to this branch goes live |
| 2 | **Gmail sync is not built.** | A Google Cloud project with an OAuth client and read-only Gmail scope. Google reviews that scope before public use. | Messages are pasted by hand. Suggestions work the same way. |
| 3 | **Figcraft was not available** in the session: no such tool was listed. | Connecting it, if designs are wanted there | Design was made in code (`docs/DESIGN.md`) |
| 4 | **BLOCKED_APPROVAL:** the keep, change and drop table in `replica/decisions.md` was not separately approved, as the `new-app-from-reference` skill asks. | The owner's look | None. It follows the PRD. |
| 5 | **Email verification is off,** and password reset codes come from a shared, rate-limited sender. | An SMTP account and a domain | Anyone can sign up with an address they do not own. It gives no access to other data. |
| 6 | **Gemini key** | Steps are in Settings, Connections | AI buttons are off (`docs/NO_KEY_AND_POST_KEY.md`) |
| 7 | **Arbeitnow is off.** Its site terms forbid storing its postings. | The owner asking Arbeitnow for permission | Fewer vacancies in the EU |
| 8 | **Search index allowance.** The daily plan needs about 900 Firecrawl credits a month, and "Search wider" comes on top. | A plan that covers it, or a lower `SEARCH_DAILY_LIMIT` in Vercel | When it is used up, LinkedIn, JobStreet, Glints and Glassdoor bring nothing new. Everything else goes on. |
| 9 | **A safety copy before each migration.** The free Neon plan keeps one snapshot. | Nothing until the next migration | `before-v5` stays until 10 January 2027 |
| 10 | **Workday's largest systems (`wd1`, `wd3`, `wd5`) turn away the live server's shared address.** 40 employers are affected, among them PwC (Singapore, Indonesia, Ireland and others), Visa, MSD, UOB, AIA and Shell. | The daily reading of these employers has to come from another machine, for example a scheduled GitHub Action with the database address as a secret. That is the owner's call. | The live site has only a few of their vacancies. All other sources go on. |

## Not verified
- A real Gemini answer, including AI cover letters. Only a stand-in was used.
- The first automatic runs of the new layers (from 02:17 in Jakarta).
- Safari and a real iPhone. The phone size was tested in Chromium.
- Receiving a password reset email and using its code. The request itself was tested.
- Dictation with a real microphone.
- Exported DOCX in Microsoft Word itself. LibreOffice opens them.
- Installing the app on a real phone.
