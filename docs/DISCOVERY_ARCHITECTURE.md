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
2. **Employers' own sites:** `robots.txt`, then the sitemap, then only pages whose address or list entry looks relevant, then `JobPosting` data. Only new pages are read. A page that leaves the sitemap is closed.
3. **Search index:** a daily plan of queries by kind of work, country and platform. A result gives a link, a title and a short excerpt, and nothing more is claimed from it. Results on an employer's own site go to layer 2 and are verified.
4. **Links people add** (as before).

## One vacancy, one record
Records from different places are linked with `duplicate_of`. The employer's own page leads, then a feed, then a search result. People see one line with every place it is published. A search result alone is **unverified**, and what its excerpt does not say
stays unknown.

## Limits kept on purpose
- Only early-career roles in the chosen kinds of work and countries are stored. This is not a copy of any job board.
- For job boards, only the title, employer, place, link and the excerpt of the search index are stored.
- No sign-in, no solving of challenges, no pretending to be a browser. A site that refuses is left alone and shown as such.
- At most one request at a time to a site, with a pause.

## Taken from ai-job-search (MIT, commit `af68201`)
Ideas, written anew: queries by kind of work rather than by job title, a listing page is not a vacancy, a vacancy that has closed is recorded and not dropped, the same text in several cities is one line, and a health check for each source. Its LinkedIn
adapter is for personal use only and is not used.
