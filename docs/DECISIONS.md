# Decisions

| # | Decision | Reason |
| --- | --- | --- |
| 1 | Neon Auth instead of self-hosted Better Auth | The brief prefers it when genuinely available. Checked on the project: it is. |
| 2 | Neon Object Storage instead of Vercel Blob | Available in this region, private, and no second provider to set up. |
| 3 | Rule-based engines before AI | The app has to be useful and honest with no key. |
| 4 | `STORAGE_*` variable names, not `AWS_*` | Hosts reserve the AWS names. |
| 5 | Production and development on separate Neon branches | Tests never touch production data. |
| 6 | Right to work is declared, never inferred | Required by the brief. Silence in a posting is "unverified". |
| 7 | No fetching of LinkedIn, Indeed or Glassdoor | Their terms forbid automated access. Paste works. |
| 8 | Gemini needs both a key and `GEMINI_MODEL` | Model names change. Guessing one would fail in a confusing way. |
| 9 | Email verification off for the first release | Shared sender is rate limited. See `docs/SECURITY.md`. |
| 10 | Case and question content in code | Arithmetic is tested and changes are reviewed. |
| 11 | Work is committed to the session branch and deployed from it | `main` did not exist, and creating it is the owner's call. |
| 12 | New Vercel project `careermasterprep` in the Hellioss team | None existed for this repository. The two existing projects belong to other work and must not be overwritten. |

## Models used for development
The brief asks for a specific model and effort. The session's model is chosen in the app, not by the work itself. Build workers ran at the requested effort.

## Approvals
`new-app-from-reference` asks for live approval of the brief, the decision table, the plan and the release. The owner supplied the brief and PRD and asked for autonomous
progress. That covers the brief, the plan and deploying a first release. The keep, change and drop table in `replica/decisions.md` follows the PRD but was **not** separately approved,
and is listed in `docs/BLOCKERS.md` for the owner to look at.

## V5 decisions, 26 December 2026
- **Sources are employers' own public feeds** (Greenhouse, Lever, Ashby, SmartRecruiters). LinkedIn, Indeed, Glassdoor, Glints and JobStreet are not read, because their terms do not allow it. (Extended on 27 December, see below.)
- **Arbeitnow is built but off.** Its API invites use, but its site terms forbid storing its postings. The owner would have to ask first.
- **Sponsorship starts as "Not stated".** Only words in the vacancy make it "stated". A place on the UK sponsor register makes it "Possible, not verified", never more.
- **Order on Discover:** sponsorship stated, open to you, not verified, not open to you. The first look shows the best six of each.
- **Years asked.** Up to two more than the person has is a note, because internships may count. More than that puts the role under "Not open to you".
- **Vacancies over a year old** stay, because the employer still lists them, but come last and say so.
- **Two-page CV text goes down to 9 pt.** An earlier limit of 9.5 pt did not match the owner's own reference, which uses 9 pt.
- **A new CV starts with the contact line and summary of the uploaded CV.** Only sentences the confirmed facts support are kept, unchanged.
- **Cover letters never state a motive.** They leave a marked gap that blocks approval until the person fills it.
- **Preparing runs while the page is open,** one job at a time. There is no background worker to pay for, and closing the page only pauses it.
- **Commits that start with "[hold]" do not deploy** (`vercel.json`), so unfinished work can be backed up safely.

## Job discovery decisions, 27 December 2026
- **Employers' own sites are read** through the sitemap and `JobPosting` data they publish for programs. The v5 statement that large consulting firms have no public source was wrong.
- **Closed job boards are found through a search index** (Firecrawl), never requested. What the index gives is an excerpt, so such a vacancy is "unverified" and its fit is at most 80.
- **It is better to show one vacancy twice than to hide a second one.** Records are joined only when employer, title, country, city and, within one source, the text agree.
- **A vacancy is closed only on a clear answer,** because a wrong closing hides a real chance for weeks.
- **A programme whose months have passed is left out,** even when the employer still lists it.
- **"Government Clearance Required? Yes" alone rules nobody out.** It does not say which clearance or who can get it, so the line is shown.
- **Records are kept after closing,** because people may have saved them. Old ones can be removed later if space becomes short.
