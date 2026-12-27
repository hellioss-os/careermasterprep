import "server-only";
import { db, profiles } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { env } from "@/lib/env";
import { interestsOf, planDay, widerQueries, type PlannedQuery } from "@/lib/discovery/plan";
import { consolidate } from "../consolidate";
import { createReader, type Reader } from "../http";
import { claimPerson, claimSearch, finishSearch, PERSON_SEARCHES, returnPerson, searchesLeft } from "./budget";
import { closeOldLeads, ingest, recheckPages } from "./ingest";
import { searchReady, searchWeb } from "./provider";

/** Not worth starting a search with less than this left. */
const LEAST_MS = 8000;
/** The index is down when it fails this often in a row. */
const FAILURES = 2;
/** After these another search would only fail in the same way. */
const FINAL = ["not_set_up", "bad_key", "no_credits", "slow_down"];

/** For employers' pages that searches lead to. A busy one is not waited for, because the time belongs to the searches. */
const pageReader = (until: number) => createReader({ until, maxBytes: 5_000_000, timeoutMs: 15_000, patienceMs: [] });

export type SearchRun = { searched: number; failed: number; found: number; kept: number; added: number; verified: number; closed: number; /** Why it stopped before the end. */ stopped: string | null };

/** Makes the searches one after another within the day's limit. A failure costs only its own search. */
export async function runSearches(queries: Pick<PlannedQuery, "query" | "within">[], { until, reader = pageReader(until) }: { until: number; reader?: Reader }): Promise<SearchRun> {
  const run: SearchRun = { searched: 0, failed: 0, found: 0, kept: 0, added: 0, verified: 0, closed: 0, stopped: null };
  const ids: string[] = [];
  const closed: string[] = [];
  let inARow = 0;
  for (const { query, within } of queries) {
    if (until - Date.now() < LEAST_MS) {
      run.stopped = "There was no time left.";
      break;
    }
    if (!searchReady()) {
      run.stopped = "The search index has no key yet.";
      break;
    }
    const line = await claimSearch(query);
    if (!line) {
      run.stopped = "The searches of the day are used up.";
      break;
    }
    const started = Date.now();
    const result = { ok: false, problem: null as string | null, listed: 0, stored: 0, closed: 0 };
    let final = false;
    try {
      const answer = await searchWeb(query, { within });
      run.searched++;
      if (answer.ok) {
        const kept = await ingest([{ query, results: answer.results }], { reader });
        Object.assign(result, { ok: true, listed: answer.results.length, stored: kept.kept, closed: kept.closed });
        ids.push(...kept.ids);
        closed.push(...kept.closedIds);
        run.found += answer.results.length;
        for (const key of ["added", "verified", "closed"] as const) run[key] += kept[key];
      } else {
        result.problem = answer.problem;
        final = FINAL.includes(answer.reason);
      }
    } catch (error) {
      console.error("storing search results failed", error instanceof Error ? error.name : "unknown");
      result.problem = "The results could not be stored.";
    }
    await finishSearch(line, { ...result, tookMs: Date.now() - started });
    inARow = result.ok ? 0 : inARow + 1;
    if (!result.ok) run.failed++;
    if (final || inARow >= FAILURES) {
      run.stopped = result.problem;
      break;
    }
  }
  // Two searches often name the same vacancy.
  run.kept = new Set(ids).size;
  await consolidate([...ids, ...closed]);
  return run;
}

/** A quarter of the day's searches is left for what people ask for themselves. */
const shareOfPlan = (limit: number) => limit - Math.floor(limit / 4);

/** The daily run: what the plan says for today, then the older records. */
export async function searchToday({ until, reader, now = new Date() }: { until: number; reader?: Reader; now?: Date }): Promise<SearchRun & { planned: number; aged: number; rechecked: number }> {
  const [people, left] = await Promise.all([db().select({ targetRoles: profiles.targetRoles, targetCountries: profiles.targetCountries }).from(profiles), searchesLeft()]);
  const limit = env().SEARCH_DAILY_LIMIT;
  const plan = searchReady() ? planDay(now, Math.min(left, shareOfPlan(limit)), interestsOf(people)) : [];
  const run = await runSearches(plan, { until, reader });
  const pages = await recheckPages(reader ?? pageReader(until), now);
  const aged = await closeOldLeads(now);
  await consolidate([...aged, ...pages.closed]);
  return { ...run, planned: plan.length, aged: aged.length, rechecked: pages.open + pages.closed.length, ...(!searchReady() && { stopped: "The search index has no key yet." }) };
}

export type WiderResult = { status: "done"; /** Vacancies the searches named. */ found: number; /** Of those, how many are new here. */ added: number } | { status: "unconfigured" | "limited" | "failed"; message: string };
const WIDER_MS = 50_000;

/** A few searches for one person's own words. */
export async function searchFor(user: Pick<CurrentUser, "id">, input: { role: string; country: string | null }, { until = Date.now() + WIDER_MS, reader }: { until?: number; reader?: Reader } = {}): Promise<WiderResult> {
  if (!searchReady()) return { status: "unconfigured", message: "The search index is not set up on this site yet, so nothing was searched." };
  if (!(await searchesLeft())) return { status: "limited", message: "The searches of this site are used up for today. They come back over the next 24 hours." };
  const mine = await claimPerson(user.id);
  if (!mine) return { status: "limited", message: `Searching wider is limited to ${PERSON_SEARCHES} times in 24 hours for each person, and to a few more for everyone together. Try again later.` };
  const run = await runSearches(widerQueries(input, new Date()), { until, reader });
  if (!run.searched || run.failed === run.searched) {
    if (!run.searched) await returnPerson(mine);
    return run.searched ? { status: "failed", message: run.stopped ?? "The search index could not be reached. Try again later." } : { status: "limited", message: "The searches of this site are used up for today. They come back over the next 24 hours." };
  }
  return { status: "done", found: run.kept, added: run.added };
}
