import "server-only";
import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { CAREER_SITES } from "@/content/sources/careers";
import { db, postings, skippedPages } from "@/db";
import { daysBetween, todayIn } from "@/lib/dates";
import { askingForMore, isCounterWork, placeInAddress, vacancyId, workBehind, worthReading } from "@/lib/discovery/career-address";
import { countriesOf, countryLabel } from "@/lib/discovery/countries";
import { readJobPage, saysExpired, statedDeadline } from "@/lib/discovery/job-page";
import { looksRelevant } from "@/lib/discovery/select";
import type { CareerSite } from "@/lib/discovery/types";
import type { Sponsorship } from "@/lib/domain/mobility";
import { createReader, SourceProblem, type Reader, type ReaderOptions } from "../http";
import { closeMissing, logQuietly, readOnOf, registerLoader, saveCheck, stalestFirst, storeRows, toRow, type GetRegister, type PostingRow, type VacancySource } from "../refresh";
import { openAllowed } from "../robots";
import { readListing } from "./sitemaps";

const PAUSE_MS = 700;
const PAGE_TIMEOUT_MS = 20_000;
/** Workday serves many employers from one system and counts what comes from one address, so these take turns and go slower. */
const WORKDAY_PAUSE_MS = 1200;
const PATIENCE_MS = [5000, 12_000, 25_000];
/** Many sites side by side, but not so many that they slow each other down. */
const LANES = 24;
/** The most time one site gets while others wait. */
const SITE_MS = 80_000;
const LEAST_MS = 4000;
/** A page that did not fit is looked at again after this long, and one that is kept a little sooner. */
const RETRY_DAYS = 60;
const REREAD_DAYS = 21;
/** A page without a vacancy in it, on a day when the site showed none that has one, may only have had a bad day. */
const BLANK_RETRY_DAYS = 3;
const REREADS_PER_RUN = 30;
const ROWS_PER_WRITE = 25;
/** So many open vacancies gone from a list at once, and this part of all of them, are checked page by page before any is closed. */
const SHRUNK = { from: 10, share: 0.4 };
/** So many pages in a row without a vacancy in them, and none with one, mean that the site publishes none for programs. */
const BLANKS = 8;

export type SiteReport = {
  board: string;
  ok: boolean;
  problem: string | null;
  /** Vacancies in the sitemap. */
  listed: number;
  /** Of those, the ones whose address does not already rule them out. */
  promising: number;
  read: number;
  stored: number;
  closed: number;
  /** Whether the sitemap is sure to be the whole list. */
  complete: boolean;
  /** Promising pages that wait for the next run. */
  left: number;
  /** It asked us to slow down, also after waiting. */
  busy: boolean;
};
export type CareersReport = { sites: SiteReport[]; waiting: number };
export type CareersOptions = { sites?: CareerSite[]; until: number; siteMs?: number; reader?: ReaderOptions };

type Known = { open: boolean; readOn: string; sponsorship: Sponsorship; deadline: string | null; url: string };

/** A date that most of the list shares is the day the file was made, not the day a page changed. */
function changeDates(entries: { lastmod: string | null }[]): boolean {
  const counts = new Map<string, number>();
  for (const { lastmod } of entries) if (lastmod) counts.set(lastmod, (counts.get(lastmod) ?? 0) + 1);
  return counts.size > 1 && Math.max(...counts.values()) < entries.length / 2;
}

async function refreshSite(site: CareerSite, reader: Reader, getRegister: GetRegister, report: SiteReport): Promise<void> {
  const source: VacancySource = { adapter: "careers", board: site.board, company: site.company, platform: site.platform, via: "sitemap", ukRegisterName: site.ukRegisterName };
  const mine = and(eq(postings.adapter, "careers"), eq(postings.board, site.board));
  const today = todayIn("UTC", new Date());

  const listing = await readListing(site, reader);
  const listed = new Map<string, { url: string; lastmod: string | null; order: number }>();
  const dated = changeDates(listing.entries);
  for (const { url, lastmod } of listing.entries) {
    if (!site.pages.test(url)) continue;
    const id = vacancyId(url);
    if (!listed.has(id)) listed.set(id, { url, lastmod: dated ? lastmod : null, order: listed.size });
  }
  report.listed = listed.size;
  report.problem = listing.problem;

  const known = new Map(
    (await db().select({ id: postings.externalId, closedAt: postings.closedAt, readOn: readOnOf, sponsorship: postings.sponsorship, deadline: postings.deadline, url: postings.url }).from(postings).where(mine)).map(
      ({ id, closedAt, ...rest }): [string, Known] => [id, { ...rest, open: closedAt === null }],
    ),
  );
  if (!listed.size && known.size) throw new SourceProblem("The site's list had no vacancies in it, which is unlikely, so nothing was changed.");
  const ofSite = and(eq(skippedPages.adapter, "careers"), eq(skippedPages.board, site.board));
  const skipped = new Map((await db().select().from(skippedPages).where(ofSite)).map((s) => [s.externalId, s.readOn]));

  // What is new, best first, and then what was read longest ago.
  const fresh: { id: string; url: string; score: number; lastmod: string; number: number }[] = [];
  const again: { id: string; url: string; readOn: string }[] = [];
  for (const [id, { url, lastmod, order }] of listed) {
    const changedSince = (day: string) => lastmod !== null && lastmod > day;
    const before = known.get(id);
    const passed = skipped.get(id);
    if (passed && !changedSince(passed) && daysBetween(passed, today) < RETRY_DAYS) continue;
    if (before?.open) {
      report.promising++;
      if (changedSince(before.readOn) || daysBetween(before.readOn, today) >= REREAD_DAYS) again.push({ id, url, readOn: before.readOn });
      continue;
    }
    const score = worthReading(url);
    if (score === null) continue;
    report.promising++;
    // Career systems count upwards, so a higher number is a newer vacancy.
    fresh.push({ id, url, score, lastmod: lastmod ?? "", number: Number(/\d{4,15}/.exec(id)?.[0] ?? -order) });
  }
  fresh.sort((a, b) => b.score - a.score || b.lastmod.localeCompare(a.lastmod) || b.number - a.number);
  again.sort((a, b) => a.readOn.localeCompare(b.readOn));
  const unlisted = [...known].filter(([id, k]) => k.open && !listed.has(id));
  // A whole list that lost much of what was open at once is more likely broken than true.
  const open = [...known.values()].filter((k) => k.open).length;
  const whole = listing.complete && !(unlisted.length >= SHRUNK.from && unlisted.length > open * SHRUNK.share);
  // Kept before, and not in a list that may be cut short. Only the page itself can tell whether it is still open.
  const asked = whole ? [] : unlisted.map(([id, k]) => ({ id, url: k.url, readOn: k.readOn })).filter((p) => p.readOn < today);
  report.complete = whole;
  const queue: { id: string; url: string }[] = [...asked.slice(0, REREADS_PER_RUN), ...again.slice(0, REREADS_PER_RUN), ...fresh];

  let rows: PostingRow[] = [];
  let unfit: string[] = [];
  let closing: string[] = [];
  const flush = async () => {
    await storeRows(rows);
    report.stored += rows.length;
    report.closed += await closeMissing(source, closing);
    const marks = unfit.map((externalId) => ({ adapter: "careers" as const, board: site.board, externalId, readOn: today }));
    if (marks.length) await db().insert(skippedPages).values(marks).onConflictDoUpdate({ target: [skippedPages.adapter, skippedPages.board, skippedPages.externalId], set: { readOn: today } });
    const taken = rows.map((r) => r.externalId).filter((id) => skipped.has(id));
    if (taken.length) await db().delete(skippedPages).where(and(ofSite, inArray(skippedPages.externalId, taken)));
    [rows, unfit, closing] = [[], [], []];
  };

  /** Pages without a vacancy in them. They count as read only once the site has shown one that has. */
  const blanks: string[] = [];
  let vacancies = 0;
  let misses = 0;
  let trouble: SourceProblem | null = null;
  let done = 0;
  for (const { id, url } of queue) {
    if (reader.timeLeft() < LEAST_MS) break;
    done++;
    const drop = () => {
      unfit.push(id);
      if (known.get(id)?.open) closing.push(id);
    };
    try {
      const page = await openAllowed(url, reader);
      report.read++;
      misses = 0;
      const html = new TextDecoder().decode(page.bytes);
      const job = readJobPage(html, page.url);
      if (!job) {
        // A page that says it is over is over. One that shows a challenge or nothing at all says nothing, so what is open stays open.
        if (known.get(id)?.open) {
          if (saysExpired(html)) closing.push(id);
          continue;
        }
        blanks.push(id);
        if (!vacancies && !known.size && blanks.length >= BLANKS) {
          trouble = new SourceProblem("The site's pages do not give their vacancies in a form for programs.");
          break;
        }
        continue;
      }
      vacancies++;
      let countries = countriesOf(job.places);
      if (!countries.length) {
        const place = placeInAddress(url, job.title);
        if (place && !job.places.length) job.places = [place];
        else if (site.country) job.places = (job.places.length ? job.places : [{ text: countryLabel(site.country), country: null }]).map(({ text }) => ({ text, country: site.country! }));
        countries = countriesOf(job.places);
      }
      const fits = !askingForMore(job.title) && !isCounterWork(job.title) && [job.department, workBehind(job.title, site.sector)].some((department) => looksRelevant({ title: job.title, department, countries }));
      const over = job.deadline !== null && job.deadline < today;
      const row = fits && !over ? await toRow(source, { ...job, externalId: id, company: site.brands ? job.company : null, deadline: statedDeadline(job) }, { description: job.description, readOn: today }, known.get(id), getRegister) : null;
      if (row) rows.push(row);
      else drop();
    } catch (error) {
      if (!(error instanceof SourceProblem)) throw error;
      if (error.gone) drop();
      else if (error.status === 429 || (reader.timeLeft() >= LEAST_MS && ++misses >= 3)) {
        trouble = error;
        break;
      }
    }
    if (rows.length + unfit.length >= ROWS_PER_WRITE) await flush();
  }
  if (vacancies) unfit.push(...blanks);
  await flush();
  // Otherwise the same pages would be first in line in every run, and nothing after them would be reached.
  if (!vacancies && known.size && blanks.length) {
    const readOn = new Date(Date.now() - (RETRY_DAYS - BLANK_RETRY_DAYS) * 86_400_000).toISOString().slice(0, 10);
    await db().insert(skippedPages).values(blanks.map((externalId) => ({ adapter: "careers" as const, board: site.board, externalId, readOn }))).onConflictDoUpdate({ target: [skippedPages.adapter, skippedPages.board, skippedPages.externalId], set: { readOn } });
  }
  report.left = queue.length - done;

  // Still listed: seen today, although only reading the page counts as having verified it.
  const still = [...known].filter(([id, k]) => k.open && listed.has(id)).map(([id]) => id);
  for (let i = 0; i < still.length; i += 500) await db().update(postings).set({ lastSeenAt: new Date() }).where(and(mine, isNull(postings.closedAt), inArray(postings.externalId, still.slice(i, i + 500))));
  if (whole) {
    report.closed += await closeMissing(source, unlisted.map(([id]) => id));
    const left = [...skipped.keys()].filter((id) => !listed.has(id));
    for (let i = 0; i < left.length; i += 500) await db().delete(skippedPages).where(and(ofSite, inArray(skippedPages.externalId, left.slice(i, i + 500))));
  }

  if (trouble) throw trouble;
}

async function readSite(site: CareerSite, options: ReaderOptions, reader: Reader, getRegister: GetRegister): Promise<SiteReport> {
  const started = Date.now();
  const report: SiteReport = { board: site.board, ok: true, problem: null, listed: 0, promising: 0, read: 0, stored: 0, closed: 0, complete: false, left: 0, busy: false };
  try {
    await refreshSite(site, reader, getRegister, report);
    const open = await db().$count(postings, and(eq(postings.adapter, "careers"), eq(postings.board, site.board), isNull(postings.closedAt)));
    await saveCheck(site, { ok: true, openRoles: open });
  } catch (error) {
    report.ok = false;
    if (error instanceof SourceProblem) {
      report.problem = error.message;
      report.busy = error.status === 429;
    }
    else {
      console.error(`discovery: careers/${site.board} failed`, error instanceof Error ? error.name : "unknown");
      report.problem = "Something went wrong while reading this source.";
    }
    try {
      await saveCheck(site, { ok: false, problem: report.problem });
    } catch {
      // The database is what failed. The report still says so.
    }
  }
  await logQuietly({ adapter: "careers", board: site.board, ok: report.ok, problem: report.problem, listed: report.listed, stored: report.stored, closed: report.closed, tookMs: Date.now() - started });
  return report;
}

/** The system behind a site: Workday's are named in the address, as in "contoso.wd3.myworkdayjobs.com". */
const systemOf = (site: CareerSite) => new URL(site.sitemaps[0]!).hostname.replace(/^[^.]+\.(?=wd\d+\.)/, "");

/** Reads employers' own sites, those read longest ago first. What does not fit into the time is read in the next run. */
export async function refreshCareers({ sites = CAREER_SITES, until, siteMs = SITE_MS, reader: options = {} }: CareersOptions): Promise<CareersReport> {
  await db().update(postings).set({ closedAt: new Date() }).where(and(eq(postings.adapter, "careers"), isNull(postings.closedAt), lt(postings.deadline, todayIn("UTC", new Date()))));
  const order = (await stalestFirst(sites)).map((s) => s.board);
  const register = registerLoader(sites.flatMap((s) => s.ukRegisterName ?? []), { ...options, until });
  // Sites on one system take turns, so that it never gets two requests at once.
  const hosts = new Map<string, CareerSite[]>();
  for (const site of order) {
    const host = systemOf(site);
    hosts.set(host, [...(hosts.get(host) ?? []), site]);
  }
  const lanes = [...hosts.values()];
  const report: CareersReport = { sites: [], waiting: 0 };
  await Promise.all(
    Array.from({ length: LANES }, async () => {
      for (let lane = lanes.shift(); lane; lane = lanes.shift()) {
        let busy = false;
        for (const site of lane) {
          const limit = Math.min(until, Date.now() + siteMs);
          // What one system refuses to one employer's list, it refuses to the next. They stay first in line.
          if (busy || until - Date.now() < 2 * LEAST_MS) {
            report.waiting++;
            continue;
          }
          const own = { pauseMs: site.platform === "workday" ? WORKDAY_PAUSE_MS : PAUSE_MS, patienceMs: PATIENCE_MS, timeoutMs: PAGE_TIMEOUT_MS, ...options, until: limit };
          const read = await readSite(site, own, createReader(own), register.get);
          report.sites.push(read);
          busy = read.busy;
        }
      }
    }),
  );
  return report;
}
