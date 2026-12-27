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

## Not verified
- A real Gemini answer, including AI cover letters. Only a stand-in was used.
- The first automatic daily refresh (03:17 in Jakarta).
- Safari and a real iPhone. The phone size was tested in Chromium.
- Receiving a password reset email and using its code. The request itself was tested.
- Dictation with a real microphone.
- Exported DOCX in Microsoft Word itself. LibreOffice opens them.
- Installing the app on a real phone.
