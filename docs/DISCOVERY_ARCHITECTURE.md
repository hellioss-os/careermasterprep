# Job discovery, revision 6

## Audit, 27 December 2026
| Part | Today | Decision |
| --- | --- | --- |
| Adapters for Greenhouse, Lever, Ashby, SmartRecruiters | 74 boards, 1,236 vacancies, tested | Keep |
| Refresh, closing, incremental texts, UK sponsor register | Works, tested | Keep and reuse |
| Sponsorship, work rights, requirements, ranking | Works, reviewed | Keep |
| Reading one job link, structured data parser | Works, only when a person adds a link | Reuse for employers' own pages |
| Employers' own career sites, Workday | Not read. **We had said large consulting firms have no public feed. That was wrong:** most publish a sitemap for crawlers. | Add |
| LinkedIn, Indeed, Glassdoor, Glints, JobStreet | Only by pasted link | Add through a search index |
| One vacancy on several platforms | Merged by title inside one list | Add a lasting link between records |
| Failure history | Only the latest check | Add a log |
| Filters | Country, group, words, recency | Add company, place, source, sponsorship, graduation, sort |

## What each source allows
Read on 27 December 2026 from its `robots.txt` and its terms.

| Source | Reading its pages | How the app finds its vacancies |
| --- | --- | --- |
| Workday sites (for example PwC) | Listed in `robots.txt` with a sitemap for each site. Pages carry `JobPosting` data. | Sitemap, then the page |
| EY, BCG, Bain, Kearney, Accenture, Unilever and other employers | Sitemap published, job pages allowed. Most carry `JobPosting` data. | Sitemap, then the page |
| McKinsey | The site refuses programs | Search index |
| LinkedIn | "The use of robots or other automated means … is strictly prohibited" | Search index. Never requested. |
| Indeed, Glassdoor | Terms and bot protection | Search index. Never requested. |
| Glints | `robots.txt` allows job pages, but its terms forbid "robots or similar data gathering" to reproduce them on another site | Search index. Never requested. |
| JobStreet, SEEK | Terms forbid robots; `robots.txt` closes job pages in Indonesia and Australia | Search index. Never requested. |
| MyCareersFuture, Kalibrr | Terms forbid storing or copying | Not used |
| Adzuna | Needs a paid licence when listings are behind a login, as here | Not used |

Search providers: Google's Custom Search closes on 1 January 2027 and takes no new customers. Brave forbids storing results. Firecrawl's terms have no such ban, so it is the one supported now, behind a small interface.

## Layers
1. **Feeds** of applicant systems (as before).
2. **Employers' own sites:** `robots.txt`, then the sitemap, then only pages whose address or list entry looks relevant, then `JobPosting` data. Only new pages are read. A vacancy is closed when it leaves a whole sitemap, when its page answers 404 or 410, or when the page says so in words. A page that shows a challenge or nothing changes nothing. When a sitemap suddenly loses more than 40% of what was open, every page is asked first.
3. **Search index:** a daily plan of queries by kind of work, country and platform. A result gives a link, a title and a short excerpt, and nothing more is claimed from it. Results on an employer's own site go to layer 2 and are verified.
4. **Links people add** (as before).

## One vacancy, one record
Records from different places are linked with `duplicate_of`. The employer's own page leads, then a feed, then a search result. People see one line with every place it is published. A search result alone is **unverified**, and what its excerpt does not say
stays unknown.

Employers also list one role once for each city, and give different roles one title. Two records of one source become one line only when a fingerprint of their texts agrees (`text-key.ts`, measured on 577 real pairs), and the line links to every city. Otherwise both are shown.

When someone saved a vacancy from a search excerpt and the employer's own page is found later, the job gets the full text and is judged again. A text the person pasted stays.

## Limits kept on purpose
- Only early-career roles in the chosen kinds of work and countries are stored. This is not a copy of any job board.
- For job boards, only the title, employer, place, link and the excerpt of the search index are stored.
- No sign-in, no solving of challenges, no pretending to be a browser. A site that refuses is left alone and shown as such.
- At most one request at a time to a site, with a pause.
- A list, its rules and its pages may lead to other addresses of the same site only.
- One person can search wider three times a day, and all people together can use half of the day's searches. The daily plan keeps the rest.
- A link a person pastes is opened once, for that person, as their browser would. `robots.txt` speaks to programs that collect pages by themselves, so it is not asked here. Closed job boards are refused all the same, and when a site refuses, the app does not try another way.

## Taken from ai-job-search (MIT, commit `af68201`)
Ideas, written anew: queries by kind of work rather than by job title, a listing page is not a vacancy, a vacancy that has closed is recorded and not dropped, the same text in several cities is one line, and a health check for each source. Its LinkedIn
adapter is for personal use only and is not used.

## Runs
The host allows each address one run a day, of at most 300 seconds. Times are UTC.

| Time | Address | What |
| --- | --- | --- |
| 19:17 | `/api/cron/search` | Up to 15 searches of the daily plan |
| 20:17 | `/api/cron/refresh` | Feeds of 74 employers' boards |
| 21:17, 22:17, 23:17 | `/api/cron/refresh?layer=careers` | 95 employers' own sites, stalest first |

After each run the records of one vacancy are linked. Every reading is kept in `sync_log` for 30 days.

## Limits found while testing
- **Indeed:** the search index does not name the employer, so no role can be kept. **SEEK Australia:** the same. Neither is integrated.
- **JobStreet:** single vacancies for Singapore and Malaysia, almost none for Indonesia. **Glints, Glassdoor:** a few, many of them old or undated.
- **Workday's largest systems turn away the live server.** Workday serves many employers from a few systems. On 27 December `wd1`, `wd3` and `wd5` (40 of the listed employers, among them PwC, Visa, MSD and most banks) answered "slow down" to the first request from Vercel, also after
  waiting, and let only a few pages through, while the same request from another machine was answered. The limit is on an address that many Vercel customers share. The app takes turns, waits up to three times, tries one employer for each system in a run and shows the source as failing. `wd12`, `wd102`, `wd105`, `wd108` and `wd504` work.
- **Workday** gives at most 100 vacancies in some sitemaps, so large employers there are read in part.
- **Not readable:** McKinsey, DBS, NAB, Deloitte UK, Arthur D. Little, Alvarez & Marsal and Astra refuse or do not answer. Bain, L.E.K., Simon-Kucher, KPMG UK, Macquarie, IBM and Telkom list no vacancies in their sitemaps. Shopee, Sea and Infosys need scripts. bp, BCA, TikTok,
  Lazada, J.P. Morgan and Rio Tinto had no sitemap at the addresses tried.
- A search result is a title, a place and an excerpt. Its fit is scored at 80 at most, and it stays unverified until an employer's own page matches it.

