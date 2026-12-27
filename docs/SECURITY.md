# Security and privacy

## What is protected
Career history, contact details, right-to-work status, recruiter messages, CV files. The repository is public, so none of this may enter it.

| Risk | Control | Checked by |
| --- | --- | --- |
| Reading another person's records | every query filters by `user_id`; foreign records look missing | a second user in every integration suite; browser test with guessed addresses |
| Skipping sign-in | pages use `requireUser`, actions use `userAction`, routes answer 401; the proxy is only a convenience | browser test without a session |
| Linking to someone else's record | ids from the browser are checked for ownership before they are stored | integration tests |
| File theft | private bucket; downloads go through a route that checks the owner; the storage key never leaves the server | integration tests |
| Harmful uploads | type decided by content, 4 MB limit, no macros, zip-bomb limits, always served as an attachment with `nosniff` | unit tests |
| Job links used to reach internal systems | address checked and pinned, redirects checked, size and time limits | unit tests |
| Script injection | React text rendering only, content security policy, no HTML from users or AI | review |
| Prompt injection | posts, CVs and transcripts are sent as data; quotes and fact ids in answers are verified; AI cannot change records | unit tests with a stand-in API |
| Cross-site requests | Next.js origin check on actions; same-origin check on upload | browser test |
| Clickjacking | `frame-ancestors 'none'` | header test |
| Secrets leaking | server-only modules, environment variables, secret scan before each commit, bundle scan | release check |
| Cost abuse of AI | daily limit per person, short timeouts, no retry on quota | unit tests |

**Forms.** Every form posts. Without that, a click before the page script loads would put a password in the address. A lint rule and a browser test guard it.

## Data handling
- **Kept**: what the person enters, uploaded files, extracted text, practice transcripts. No audio.
- **Sent out**: nothing today. With a Gemini key, pressing an AI button sends the text that feature needs. The Connections page says so.
- **Logs**: error names and places, never content.
- **Export and deletion**: Settings. Deletion removes every stored file, then records and the sign-in account together. Neon history can hold deleted rows for up to 6 hours.

## Known limits
- **Email addresses are not verified at sign-up.** Someone could register an address they do not own. It gives no access to anyone's data. Turning verification on is one setting, best done together with a proper mail sender.
- Password reset codes come from Neon's shared sender, which is rate limited.
- `script-src` allows inline scripts because Next.js needs them without a nonce proxy.
- The app role owns its tables. A separate role with fewer rights is a later step.
- The development branch was copied from production, so both use the same database password. Give one of them a new password in Neon before other people get access to development.
- After an account is deleted, another signed-in device can stay signed in for up to 5 minutes. It sees nothing and cannot recreate the account.
- Service rate limits for sign-in are the auth service's own.

## Added in v5
- **Private references.** The owner's CV and the screenshot of another person's CV are kept outside git (`private/`, ignored). Templates were rebuilt from measurements. Tests use invented people.
- **Feeds.** Vacancy text is reduced to plain text and always rendered as text. Only `http` and `https` addresses become links. Each reading has limits on time and size.
- **Scheduled refresh** needs `CRON_SECRET`. Without it the address answers 503, with a wrong one 401.
- **Vacancies hold nothing about any person.** Saved, dismissed and prepared records belong to one account and go with it.
- **Addresses from outside.** Sitemaps, redirects and search results can name any address. Reading stays on the site of the list, on `https`, without a port or a sign-in, and job boards that forbid programs are refused before any request leaves.
- **Search index.** The words of "Search wider" go to Firecrawl. Name, email, profile and account do not. The log keeps only a value that is the same for the same person.
- **Submitting.** No code sends an application. Only the person's own click records one as sent.
