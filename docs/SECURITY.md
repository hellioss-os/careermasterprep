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

## Data handling
- **Kept**: what the person enters, uploaded files, extracted text, practice transcripts. No audio.
- **Sent out**: nothing today. With a Gemini key, pressing an AI button sends the text that feature needs. The Connections page says so.
- **Logs**: error names and places, never content.
- **Export and deletion**: Settings. Deletion removes files, then records, then the sign-in account, at once. Neon history can hold deleted rows for up to 6 hours.

## Known limits
- **Email addresses are not verified at sign-up.** Someone could register an address they do not own. It gives no access to anyone's data. Turning verification on is one setting, best done together with a proper mail sender.
- Password reset codes come from Neon's shared sender, which is rate limited.
- `script-src` allows inline scripts because Next.js needs them without a nonce proxy.
- The app role owns its tables. A separate role with fewer rights is a later step.
- Service rate limits for sign-in are the auth service's own.
