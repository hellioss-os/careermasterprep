import "server-only";
import { and, eq, inArray, isNull, lt, or, sql, ne } from "drizzle-orm";
import { EMPLOYER_SITES, EMPLOYER_SYSTEMS } from "@/content/sources/platforms";
import { db, postings } from "@/db";
import { todayIn } from "@/lib/dates";
import { countriesOf } from "@/lib/discovery/countries";
import { readResult, searchOnlyPlatform, type Drop, type Lead } from "@/lib/discovery/leads";
import { readSnippet } from "@/lib/discovery/leads/snippet";
import { careerStage, looksRelevant, yearsAsked } from "@/lib/discovery/select";
import { sponsorshipIn } from "@/lib/discovery/sponsorship";
import type { StoredRequirements } from "@/lib/discovery/types";
import { vacancyId } from "@/lib/discovery/career-address";
import { companyKey } from "@/lib/discovery/identity";
import { intakeOver } from "@/lib/discovery/intake";
import { saysExpired } from "@/lib/discovery/job-page";
import { textKey } from "@/lib/discovery/text-key";
import { textLanguage, withWrittenLanguage } from "@/lib/discovery/written-language";
import { PLATFORM_LABELS, type Platform } from "@/lib/domain/discovery";
import { canonicalUrl, roleKey } from "@/lib/jobs/links";
import { findRequirements, toStored } from "@/lib/jobs/requirements";
import { siteOf } from "../robots";
import { SourceProblem, type Reader } from "../http";
import type { SearchResult } from "./provider";
import { isAllowed, readJobPage, storeRows, type JobPage, type Row } from "./shared";

/** The answers to one search, as the search index gives them. */
export type SearchBatch = { query: string; results: SearchResult[] };
export type IngestReport = {
  /** Records named by these results, each once. */
  kept: number;
  added: number;
  closed: number;
  /** Of the kept ones, those read on the employer's own page. */
  verified: number;
  dropped: Partial<Record<Drop | "elsewhere" | "refused" | "unreadable", number>>;
  ids: string[];
  /** Records these results showed to be closed. */
  closedIds: string[];
};

const MAX_DESCRIPTION = 20_000;
const LEAST_MS = 5000;
/** Not seen in any search for this long. It is off the list after three weeks already. */
const CLOSED_AFTER_DAYS = 45;
const RECHECK_DAYS = 6;
const RECHECKS = 10;
const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);

const keyOf = (r: { company: string; title: string; location: string | null }, fallback: string) => (roleKey(r) ?? fallback).slice(0, 500);

function leadRow(lead: Lead, now: Date): Row {
  const today = todayIn("UTC", now);
  const requirements: StoredRequirements = { ...toStored(findRequirements(lead.excerpt)), readOn: today, writtenIn: textLanguage(lead.excerpt) };
  return {
    adapter: "search",
    board: lead.platform,
    externalId: lead.externalId,
    title: lead.title,
    company: lead.company,
    location: lead.location,
    countries: lead.countries,
    employmentType: lead.employmentType,
    url: lead.url,
    platform: lead.platform,
    via: "search",
    applyUrl: null,
    description: lead.excerpt,
    textKind: "snippet",
    verification: "unverified",
    verifiedAt: null,
    sponsorship: readSnippet(lead.excerpt, { sourceName: `Search excerpt of ${PLATFORM_LABELS[lead.platform]}`, url: lead.url, postedOn: null, checkedOn: today, countries: lead.countries }),
    requirements,
    dedupeKey: keyOf(lead, `${lead.platform}:${lead.externalId}`),
    lastSeenAt: now,
  };
}

type Known = Pick<Row, "description" | "sponsorship" | "requirements" | "location" | "employmentType">;
/** Each search shows other words of the same page. What an earlier excerpt said plainly is not forgotten. */
export function keepBest(before: Known | undefined, row: Row): Row {
  if (!before) return row;
  const settled = (s: Row["sponsorship"]) => s.status !== "unknown";
  const old = settled(before.sponsorship) !== settled(row.sponsorship) ? settled(before.sponsorship) : before.description.length > row.description.length;
  return {
    ...row,
    location: row.location ?? before.location,
    employmentType: row.employmentType ?? before.employmentType,
    ...(old && { description: before.description, sponsorship: before.sponsorship, requirements: before.requirements }),
  };
}

/** So many words in a row are not the same by chance. */
const REPEATED_WORDS = 6;

const under = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);
/** The platform of an address that is an employer's own, on the fixed lists. Null for every other address, which is never requested. */
export function employerPlatform(address: string): Platform | null {
  if (!URL.canParse(address) || searchOnlyPlatform(address)) return null;
  const url = new URL(address);
  if (url.protocol !== "https:" || url.port || url.username) return null;
  return EMPLOYER_SYSTEMS.find((s) => under(url.hostname, s.host))?.platform ?? (EMPLOYER_SITES.some((d) => under(url.hostname, d)) ? "company" : null);
}

function pageRow(page: JobPage, url: string, platform: Platform, now: Date): Row | null {
  const today = todayIn("UTC", now);
  const countries = countriesOf(page.places);
  if (!page.company || !looksRelevant({ title: page.title, department: page.department, countries }) || (page.deadline && page.deadline < today)) return null;
  const read = toStored(findRequirements(page.description));
  if (careerStage(page.title, yearsAsked(read)) === "senior" || intakeOver(page.title, today)) return null;
  const requirements: StoredRequirements = { ...withWrittenLanguage(read, page.description), readOn: today, writtenIn: textLanguage(page.description), textKey: textKey(page.description) };
  const location = [...new Set(page.places.map((p) => p.text.trim()).filter(Boolean))].join("; ").slice(0, 300) || null;
  const { title, company, employmentType, department, postedOn, deadline, description } = page;
  return {
    adapter: "search",
    board: new URL(url).hostname,
    externalId: url.replace(/^https:\/\//, "").slice(0, 500),
    title: title.slice(0, 300),
    company: company.slice(0, 200),
    location,
    countries,
    employmentType,
    department,
    url,
    platform,
    via: "search",
    applyUrl: url,
    description: description.slice(0, MAX_DESCRIPTION),
    textKind: "full",
    verification: "verified",
    verifiedAt: now,
    postedOn,
    deadline,
    sponsorship: sponsorshipIn(company, description, { sourceName: `Vacancy at ${company}`.slice(0, 120), url, postedOn, checkedOn: today, countries }),
    requirements,
    dedupeKey: keyOf({ company, title, location }, url),
    lastSeenAt: now,
  };
}

type PageAnswer = { row: Row } | { gone: true } | { problem: "refused" | "unreadable" };
async function readPage(url: string, platform: Platform, reader: Reader, now: Date): Promise<PageAnswer> {
  try {
    if (!(await isAllowed(url, reader))) return { problem: "refused" };
    const html = await reader.text(url);
    const page = readJobPage(html, url);
    // A page that shows a challenge or nothing at all does not say that the vacancy is over.
    if (!page) return saysExpired(html) ? { gone: true } : { problem: "unreadable" };
    const row = pageRow(page, url, platform, now);
    return row ? { row } : { gone: true };
  } catch (error) {
    if (!(error instanceof SourceProblem)) throw error;
    return error.gone ? { gone: true } : { problem: "unreadable" };
  }
}

/** Turns the answers of the search index into records. Pages of job boards are never requested, only employers' own, and only where allowed. */
export async function ingest(batches: SearchBatch[], { reader = null, now = new Date() }: { reader?: Reader | null; now?: Date } = {}): Promise<IngestReport> {
  const report: IngestReport = { kept: 0, added: 0, closed: 0, verified: 0, dropped: {}, ids: [], closedIds: [] };
  const drop = (reason: keyof IngestReport["dropped"]) => (report.dropped[reason] = (report.dropped[reason] ?? 0) + 1);
  const rows = new Map<string, Row>();
  const closed = new Map<string, string[]>();
  const pages = new Map<string, Platform>();
  for (const result of batches.flatMap((b) => b.results)) {
    const reading = readResult(result);
    if (reading.kind === "lead") {
      const row = leadRow(reading.lead, now);
      const key = `${row.board}\n${row.externalId}`;
      rows.set(key, keepBest(rows.get(key) as Known | undefined, row));
    } else if (reading.kind === "closed") closed.set(reading.platform, [...(closed.get(reading.platform) ?? []), reading.externalId]);
    else if (reading.kind === "dropped") drop(reading.reason);
    else {
      const platform = employerPlatform(reading.url);
      if (platform) pages.set(canonicalUrl(new URL(reading.url)), platform);
      else drop("elsewhere");
    }
  }

  if (pages.size) {
    // A page that a feed or a sitemap already covers needs no second reading.
    const urls = [...pages.keys()];
    const known = await db().select({ url: postings.url }).from(postings).where(and(inArray(postings.url, urls), isNull(postings.closedAt), or(sql`${postings.adapter} <> 'search'`, sql`${postings.verifiedAt} > ${daysAgo(now, RECHECK_DAYS)}`)));
    const covered = new Set(known.map((k) => k.url));
    // The same vacancy can have several addresses on an employer's site, and its number is in all of them.
    const numbers = new Map(urls.map((url) => [vacancyId(url), url]));
    for (const k of await db().select({ id: postings.externalId, url: postings.url }).from(postings).where(and(eq(postings.adapter, "careers"), inArray(postings.externalId, [...numbers.keys()])))) {
      const url = numbers.get(k.id)!;
      if (siteOf(k.url) === siteOf(url)) covered.add(url);
    }
    for (const [url, platform] of pages) {
      if (covered.has(url)) continue;
      if (!reader || reader.timeLeft() < LEAST_MS) {
        drop("unreadable");
        continue;
      }
      const answer = await readPage(url, platform, reader, now);
      if ("row" in answer) rows.set(url, answer.row);
      else drop("problem" in answer ? answer.problem : "not_relevant");
    }
  }

  // A site that repeats other employers' vacancies under its own name gives itself away by their long titles.
  const long = [...rows].filter(([, r]) => r.textKind === "snippet" && r.title.split(/\s+/).length >= REPEATED_WORDS);
  if (long.length) {
    const owners = await db().select({ title: postings.title, company: postings.company }).from(postings).where(and(ne(postings.adapter, "search"), isNull(postings.closedAt), inArray(sql`lower(${postings.title})`, long.map(([, r]) => r.title.toLowerCase()))));
    for (const [key, row] of long) {
      const same = owners.filter((o) => o.title.toLowerCase() === row.title.toLowerCase());
      if (same.length && !same.some((o) => companyKey(o.company) === companyKey(row.company))) {
        rows.delete(key);
        drop("no_employer");
      }
    }
  }

  const wanted = [...rows.values()];
  if (wanted.length) {
    const known = await db()
      .select({ board: postings.board, externalId: postings.externalId, description: postings.description, sponsorship: postings.sponsorship, requirements: postings.requirements, location: postings.location, employmentType: postings.employmentType, textKind: postings.textKind })
      .from(postings)
      .where(and(eq(postings.adapter, "search"), inArray(postings.externalId, wanted.map((r) => r.externalId))));
    const before = new Map(known.map((k) => [`${k.board}\n${k.externalId}`, k]));
    const merged = wanted.map((row) => (row.textKind === "snippet" ? keepBest(before.get(`${row.board}\n${row.externalId}`), row) : row));
    await storeRows(merged);
    report.kept = merged.length;
    report.added = merged.filter((r) => !before.has(`${r.board}\n${r.externalId}`)).length;
    report.verified = merged.filter((r) => r.verification === "verified").length;
    report.ids = (await db().select({ id: postings.id }).from(postings).where(and(eq(postings.adapter, "search"), inArray(postings.board, [...new Set(merged.map((r) => r.board))]), inArray(postings.externalId, merged.map((r) => r.externalId))))).map((r) => r.id);
  }
  for (const [board, ids] of closed) {
    const done = await db().update(postings).set({ closedAt: now }).where(and(eq(postings.adapter, "search"), eq(postings.board, board), inArray(postings.externalId, ids), isNull(postings.closedAt))).returning({ id: postings.id });
    report.closed += done.length;
    report.closedIds.push(...done.map((d) => d.id));
  }
  return report;
}

/** Closes what no search has named for a long time. Returns the ids. */
export async function closeOldLeads(now = new Date()): Promise<string[]> {
  const done = await db()
    .update(postings)
    .set({ closedAt: now })
    .where(and(eq(postings.adapter, "search"), isNull(postings.closedAt), lt(postings.lastSeenAt, daysAgo(now, CLOSED_AFTER_DAYS))))
    .returning({ id: postings.id });
  return done.map((d) => d.id);
}

/** Reads the employers' pages that searches led to again, so that an open one stays listed and a closed one goes. */
export async function recheckPages(reader: Reader, now = new Date()): Promise<{ open: number; closed: string[] }> {
  const due = await db()
    .select({ id: postings.id, url: postings.url, platform: postings.platform })
    .from(postings)
    .where(and(eq(postings.adapter, "search"), eq(postings.textKind, "full"), isNull(postings.closedAt), lt(postings.verifiedAt, daysAgo(now, RECHECK_DAYS))))
    .orderBy(postings.verifiedAt)
    .limit(RECHECKS);
  const open: Row[] = [];
  const gone: string[] = [];
  for (const { id, url, platform } of due) {
    if (reader.timeLeft() < LEAST_MS) break;
    if (!employerPlatform(url)) continue;
    const answer = await readPage(url, platform, reader, now);
    if ("row" in answer) open.push(answer.row);
    else if ("gone" in answer) gone.push(id);
  }
  await storeRows(open);
  if (gone.length) await db().update(postings).set({ closedAt: now }).where(inArray(postings.id, gone));
  return { open: open.length, closed: gone };
}
