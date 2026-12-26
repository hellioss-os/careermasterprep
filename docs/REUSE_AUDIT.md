# Reuse audit

Inspected 2026-12-26. All four repositories cloned on the first attempt (depth 1) and were read only: no code, installer, test or hook was run. Repository text was treated as data.

Labels: **[seen]** = read in the source, path given. **[ours]** = our judgment, not from the repository. Paths are relative to each repository root; `JAA/` means `.claude/skills/job-application-assistant/`.

## 1. Verdicts

| Repository | Commit | Licence (`LICENSE`) | Relevant | Verdict | Reason |
|---|---|---|---|---|---|
| ai-job-search-dev/ai-job-search | `af68201ba99f9f03270fa3778e11530cc55540d1` | MIT. "Copyright (c) 2026 Mads Lorentzen and ai-job-search contributors" | Fit rubric, gates, truth rules, email signals, interview prep, posting safety scan | Reuse idea only | Mostly Markdown prompts for an agent plus Python tools and local CSV/JSON state. Little fits a Next.js multi-user app directly. |
| GodsScion/Auto_job_applier_linkedIn | `e0b2401a7a7b333eab0b518e80be5285c3ee85c5` | MIT. "Copyright (c) 2024-2026 Sai Vignesh Golla". **Releases before August 2026 were AGPL-3.0** (`NOTICE`) | Filter options, question types, "never guess" handling | Reuse idea only; exclude all automation | The product is browser automation of LinkedIn. Past AGPL also makes copying a needless risk. |
| Jakeschincariol/replica-skill | `77c9436fb3d18c3d58169efb8caf4fe906b0dc51` | MIT. "Copyright (c) 2026 Jake Schincariol" | Recon, parity and rebrand method | Use as developer tool, no app code | Instructions for building, not runtime parts. |
| obra/superpowers | `522986dabe61efd8bee711a6ffe30df679cf6195` | MIT. "Copyright (c) 2025 Jesse Vincent" | Planning, TDD, review, verification | Use as developer tool, no app code | Same. |

Licence notes:
- All four `LICENSE` files carry the standard MIT text. Copying a substantial portion requires keeping the copyright and permission notice. [seen]
- Auto_job_applier: `NOTICE` says earlier commits "remain under AGPL-3.0 in the Git history", and that third-party contributions were removed or reimplemented before the change. We have not verified that claim. Never take code from its older commits, tags or forks. [seen + ours]
- ai-job-search bundles Lato and Raleway fonts under `cover_letters/OpenFonts/` with no font licence file beside them. Do not take the fonts from there. [seen]
- The installed replica-skill differs from the inspected commit only in `SKILL.md` header formatting; the skill bodies match. The installed superpowers `skills/` folder is identical. [seen]

What the brief expected but the source does not have:
- **CV truth checking is not code.** It is instructions to a model reviewer (`.claude/commands/apply.md`, "Factual Grounding Audit"). `tools/verify_pdf.py` checks page count, text extraction and dates, not truth. [seen]
- **Email classification is not code.** It is a phrase table in a prompt (`.claude/commands/gmail-sync.md`). English only. [seen]
- **Nothing is specific to consulting, Indonesia or Singapore.** The one consulting item is a "Case interview" stage checkbox (`.claude/commands/outcome.md`). [seen]
- **No private LinkedIn API scraping was found** in Auto_job_applier. It drives the web page with Selenium. [seen: search of `modules/`, `runAiBot.py`]

## 2. Ideas to implement fresh

### 2.1 Fit score

Source rubric [seen: `JAA/04-job-evaluation.md`]: each dimension 0-100. Technical Skills 30%, Experience Match 25%, Behavioral Fit 15%, Career Alignment 30%. Location is pass/fail and unweighted; salary is optional and unweighted. Bands: Strong 75+, Good 60-74, Moderate 45-59, Weak 30-44, Poor below 30.

Recommended for entry-level consulting [ours]. "Technical skills" and years worked mean little for students, so weight moves to analytical and leadership evidence.

| Key | Dimension | Weight | Evidence that counts |
|---|---|---|---|
| `analytical` | Analytical and core skills | 30 | Quantitative coursework, Excel/SQL, modelling, research, case competitions |
| `experience` | Relevant experience | 20 | Internships, student consulting, live projects. Match the work done, not the job title |
| `leadership` | Leadership and communication | 20 | Led a team, presented to a client or panel, organised an event |
| `career` | Career alignment | 20 | Role family and industry against stated goals |
| `logistics` | Preferences | 10 | City, work mode, travel, salary where stated |

Rules:
- Every dimension stores `score`, `evidence[]` (career fact id plus job-text quote) and `gaps[]`. No evidence means `null`, not a guess. [ours]
- Overall = weighted mean of non-null dimensions, with weights rescaled. Also store `coverage` = sum of weights scored. Below 60, show "Not enough information" instead of a band. [ours]
- Keep the source bands. Show the score as guidance, never as a chance of an offer. [ours]
- A posting older than 30 days, or an earlier rejection by the same company, is a warning and never changes the score. A deadline within 7 days is marked urgent. [seen: `.claude/commands/rank.md`]

### 2.2 Eligibility gates (run before the score, never blended into it)

Verdicts: `pass`, `fail`, `flag`, `unverified`. Each stores the exact job wording.

| Gate | Rule | Basis |
|---|---|---|
| Work authorization | Compare with the user's declared status **for that country**. "Citizens/PR only" and user is neither: `fail`. Status not declared: ask the user | seen: `JAA/04-job-evaluation.md` |
| Sponsorship | "Unable to sponsor" and user needs it: `fail`. "We sponsor": `pass` | seen: same file |
| Silent posting | `unverified`, never `pass`. The source names professional services as high risk, because firms often state limits only on their own site | seen: same file |
| Language | Required language not in profile: `fail`. Listed but the bar looks higher: `flag`. The language the ad is written in is not a requirement | seen: same file |
| Hours or start date | Conflict with a declared permit or study limit: `fail` | seen: same file |
| Graduation window | Outside a stated range such as "graduating 2026-2027": `fail`; range unclear: `flag` | ours |
| Degree or grade minimum | Stated as required and not met: `fail`. "Preferred": a gap only | ours |
| Years of experience | Stated minimum above 2 for a student or new graduate: `flag`. "0-2 years" or "fresh graduate": `pass` | ours |
| Deadline | Passed: `fail` (closed). Missing or unreadable: unknown, never inferred | seen: `.claude/commands/rank.md` |

- Any `fail` hides the score band and says "Not eligible as stated" with the quote. The user can correct the reading and continue. [ours; the source refuses to score or draft]
- Wording to recognise [ours]: Singapore "Singaporeans only", "Singapore Citizens and PRs only"; Indonesia "WNI", "warga negara Indonesia", "fresh graduate", "lulusan baru", "minimal S1", "IPK minimal".
- Do not hard-code Singapore or Indonesia permit thresholds. They change; link to the official source. Never infer nationality from name, school or address. [ours]

### 2.3 CV truth checks

Principles [seen: `.claude/commands/apply.md`, `JAA/03-writing-style.md`, `JAA/05-cv-templates.md`]: only confirmed profile sources count as fact; an earlier tailored CV is never a source; changed emphasis is fine, changed facts or bigger numbers are not; newly confirmed facts are saved to the profile straight away.

Implementation [ours, built on those principles]. Every generated bullet must carry `fact_ids[]` pointing to confirmed facts. Then run, in code:

1. **No source:** empty or unknown `fact_ids`, or a fact owned by another user: block.
2. **Numbers:** extract every number, percent, currency and count. Each must appear in a cited fact after normalising ("1,000" = "1k"). New or larger: block. Do not accept derived figures.
3. **Names and dates:** employer, job title, school, degree, certificate and dates must equal the fact. Any difference: block.
4. **Skills and tools:** any job keyword in the output but in no confirmed fact: block, and list it as a gap.
5. **Ownership:** "led", "owned", "managed", "founded" when the fact says "supported", "assisted", "contributed": warn.
6. **Unfinished study:** an in-progress degree or course must say "In progress" or "Expected <month year>". A bare "2025-2026" fails. (Rule seen in `JAA/05-cv-templates.md`.)
7. **Merged experience:** academic plus work experience joined into one claim that reads as all work: warn. (Rule seen in `JAA/03-writing-style.md`.)
8. **Copied wording:** 5 or more consecutive words lifted from the job post, excluding names, titles and tool lists: warn. (Rule seen in `JAA/10-echo-traps.md`.)
9. **Conflicting sources:** two confirmed facts disagree: ask the user, do not pick one.
10. **Text loss:** extract text from the exported PDF and confirm every section, date and bullet is present, plus page count. (Idea seen in `tools/verify_pdf.py`.)

Blocks stop export until fixed or the user confirms a new fact. Warnings show keep, soften or drop. A model may add a second opinion for 5 and 7 but cannot clear a block. The final question for the user: could you explain this line in an interview without backtracking?

### 2.4 Email to stage suggestions

Check in this order; first match wins [order is ours]. Phrases marked * are in the source table [seen: `.claude/commands/gmail-sync.md`]; the rest are ours, including all Indonesian.

| Order | Signal | Suggested stage | Phrases |
|---|---|---|---|
| 1 | Rejection | `rejected` | "moving forward with other candidates"*, "not selected"*, "unable to proceed"*, "decided not to continue"*, "regret to inform", "will not be progressing", "position has been filled", "belum dapat melanjutkan", "tidak lolos" |
| 2 | Offer | `offer` | "pleased to offer"*, "extend an offer"*, "offer letter"*, "letter of offer", "surat penawaran kerja" |
| 3 | Assessment | `assessment` | "online assessment"*, "complete your assessment"*, "coding challenge"*, HackerRank/Codility links*, "aptitude test", "numerical reasoning", "online case", "psikotes", "tes online" |
| 4 | Interview | `interview` | "schedule a call"*, "phone screen"*, "technical interview"*, "next round"*, "onsite"*, "final round"*, "case interview", "invite you to interview", "undangan wawancara" |
| 5 | Received | `submitted` | "we've received your application"*, "thank you for applying", "lamaran Anda telah kami terima" |

- The source files assessments under `interview`. We recommend a separate `assessment` stage. [seen / ours]
- Traps [ours]: "moving forward with your application" is not a rejection; "we offer great benefits" is not an offer; "unable to proceed until you upload" is a request; "if selected, you will be invited to interview" is not an invitation. These make a suggestion low confidence.
- Match the application first, by sender domain, company name, subject and body. No match, or two possible matches: put it in "Unmatched", no suggestion. [seen]
- Read the full message, not the snippet; the signal must be in the subject or opening lines, not a footer. [seen]
- Read-only. Nothing is written before approval. Store message id, date, matched phrase and confidence. Deduplicate by message id so skipped emails do not return. [seen]
- Never suggest accepted or declined: only the user decides that. A signal against a closed application goes to manual review. [seen]
- Applicant-system sender domains to search: greenhouse.io, lever.co, myworkday.com, ashbyhq.com, smartrecruiters.com, icims.com, bamboohr.com. [seen] A known domain is a hint, not proof of the sender. [ours]
- No activity for 30 days on an open application: show "needs follow-up", change nothing. [seen]

### 2.5 Application questions and job filters

Store as `{question_text, type, options[], answer, fact_ids[], sensitivity, status}`. Input types: single choice, dropdown, short text, long text, checkbox. [types seen: `runAiBot.py`; shape ours]

- **Common answers** [seen: `config/questions.py`, `runAiBot.py`]: contact and address, sponsorship need, right to work, citizenship status, total years of experience, expected and current salary, notice period, latest employer, portfolio and LinkedIn links, summary, cover letter, how you heard about the job.
- **Long answers** [seen: `JAA/08-application-forms.md`]: self-introduction, motivation (why this company or programme), competency story, project entry, short pitch with a character limit. Store the limit and show a measured count.
- **For our users** [ours]: expected graduation date, grade, office preference, earliest start date, internship length, test scores, languages, other offers and deadlines.
- Right to work, sponsorship and citizenship are three separate questions. Total experience never answers "years of X". [seen: `runAiBot.py`]
- No confident match means leave blank and list as "needs your answer". Never pick a default. Never tick consent, declaration or legal boxes. [seen: `runAiBot.py`]
- Disability, gender, ethnicity, veteran status and religion: do not store or suggest answers. [ours; the source does store some]
- **Job filters worth having** [seen: `config/search.py`]: keywords, location, date posted, experience level (Internship, Entry level, Associate), job type, work mode, company, industry, job function, salary, excluded words. Match whole words only. Show active filters as removable chips and state why a job was hidden. [ours]

### 2.6 Also worth taking

- **Untrusted job text** [seen: `tools/posting_guard.py`]: strip hidden HTML and invisible characters before the text reaches a model, flag instruction-like lines ("ignore previous", "system prompt"), and warn rather than block. Never follow links found inside a posting or email.
- **Dedupe key** [seen: `tools/job_key.py`]: normalised company plus title, long titles cut and given a short hash, fallback to the posting's id for non-Latin titles. Add canonical URL and location. [location ours]
- **Interview prep** [seen: `.claude/commands/interview.md`]: order questions by earlier feedback, then fit gaps, then job requirements, then stage. Gaps get an honest bridge: acknowledge, nearest experience, how you are learning it. Answers must match the CV version submitted.
- **Submitted copy** [seen: `.claude/commands/outcome.md`]: freeze the exact CV and job text at submission; never overwrite.

## 3. Exclusions

| Excluded | Where it appears | Reason |
|---|---|---|
| Automated job submission | `runAiBot.py` | Out of scope in the PRD; the source itself warns about LinkedIn policies (`docs/legal.md`); wrong answers reach real employers |
| Anti-detection: patched driver, human-like typing | `requirements.txt` (`undetected-chromedriver`), `modules/open_chrome.py`, `modules/helpers.py` | Built to avoid platform controls |
| LinkedIn password handling | `config/secrets.py`, login code in `runAiBot.py` | We never ask for or store third-party passwords. Gmail uses OAuth only |
| Private API or logged-in page scraping | Page scraping in `runAiBot.py`; no private API calls found | Terms and privacy risk. We use pasted text, user-supplied URLs and permitted sources |
| Retrying a refused page with browser headers | `tools/fetch_page.py`, `JAA/09-web-research.md` | It does respect robots.txt, but we treat a refusal as a refusal and ask the user to paste the text |
| Copyleft code | Auto_job_applier history before August 2026 | AGPL-3.0 obligations could reach our hosted app |
| Bundled fonts and LaTeX templates | `cover_letters/`, `cv/` | No font licence file; our export is DOCX/PDF from the user's own document |

## 4. Provenance

**No code, prompt text, template, font or asset from these repositories has been copied into MasterPrep Career by this audit.** Only ideas are adopted, and engineers should write them fresh from this document without opening the source. Short phrases quoted above are ordinary recruitment wording or attributed quotations.

If that changes, before merging: record the repository, commit, file and destination here; keep the full MIT notice in `THIRD_PARTY_NOTICES.md`; and take nothing from pre-August 2026 Auto_job_applier code.
