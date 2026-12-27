import "server-only";
import { and, eq, inArray, isNull, lte, sql, type SQL } from "drizzle-orm";
import { BOARDS } from "@/content/sources/boards";
import { db, postings, sourceChecks } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { daysBetween, todayIn } from "@/lib/dates";
import { countriesOf } from "@/lib/discovery/countries";
import { nextRefreshAt, REFRESH_PAUSE_MINUTES } from "@/lib/discovery/page";
import { findRegisterFile, parseRegister, registerKey } from "@/lib/discovery/register";
import { careerStage, looksRelevant, yearsAsked } from "@/lib/discovery/select";
import { readSponsorship, withRegister, type Register } from "@/lib/discovery/sponsorship";
import type { Board, FeedPosting, StoredRequirements } from "@/lib/discovery/types";
import type { FoundVia, Platform, SourceAdapter } from "@/lib/domain/discovery";
import { textLanguage, withWrittenLanguage } from "@/lib/discovery/written-language";
import type { Sponsorship } from "@/lib/domain/mobility";
import { UserError } from "@/lib/errors";
import { roleKey } from "@/lib/jobs/links";
import { findRequirements, toStored } from "@/lib/jobs/requirements";
import { adapters, readBoard } from "./adapters";
import { createReader, SourceProblem, type Reader, type ReaderOptions } from "./http";
import { logSync } from "./log";

const MAX_DESCRIPTION = 20_000;
const ROWS_PER_WRITE = 25;
/** Not worth starting another board with less than this left. */
const LEAST_MS = 5000;
/** Texts that take a request of their own are read again after this long, a few at a time. */
const REREAD_DAYS = 7;
const REREADS_PER_BOARD = 20;
const REGISTER_PAGE = "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers";

export type BoardReport = { adapter: string; board: string; ok: boolean; problem: string | null; listed: number; stored: number; closed: number; /** False when time ran out part way. It is then first in line next time. */ finished: boolean };
export type RefreshReport = { boards: BoardReport[]; waiting: number; registerDate: string | null };
export type RefreshOptions = {
  boards?: Board[];
  /** Time to stop, as Date.now() milliseconds. */
  until: number;
  reader?: ReaderOptions;
};

/** What every layer has to say about where its vacancies come from. */
export type VacancySource = { adapter: SourceAdapter; board: string; company: string; platform: Platform; via: FoundVia; ukRegisterName?: string };

const keyOf = (b: { adapter: string; board: string }) => `${b.adapter}/${b.board}`;

/** Read once in a run, and only when a vacancy needs it. Null when the register could not be read. */
export function registerLoader(names: string[], options: ReaderOptions) {
  let loaded: Promise<Register | null> | undefined;
  const load = async (): Promise<Register | null> => {
    const reader = createReader(options);
    try {
      const file = findRegisterFile(await reader.text(REGISTER_PAGE));
      const entries = file && parseRegister(await reader.text(file.url), names);
      return entries ? { url: REGISTER_PAGE, date: file.date, entries } : null;
    } catch (error) {
      if (error instanceof SourceProblem) return null;
      throw error;
    }
  };
  return { get: () => (loaded ??= load()), peek: () => loaded ?? Promise.resolve(null) };
}

export type GetRegister = () => Promise<Register | null>;

type Stored = { externalId: string; description: string; sponsorship: Sponsorship; /** The day its text was read. */ readOn: string };
export type PostingRow = typeof postings.$inferInsert;
/** The day the text of a stored vacancy was read. */
export const readOnOf = sql<string>`coalesce(${postings.requirements}->>'readOn', ${postings.firstSeenAt}::date::text)`;

const excluded = (name: string) => sql.raw(`excluded.${name}`);
/** Adds vacancies, or brings those already known up to date and opens them again. Every layer stores through this. */
export async function storeRows(rows: PostingRow[]): Promise<void> {
  for (let i = 0; i < rows.length; i += ROWS_PER_WRITE) {
    await db()
      .insert(postings)
      .values(rows.slice(i, i + ROWS_PER_WRITE))
      .onConflictDoUpdate({
        target: [postings.adapter, postings.board, postings.externalId],
        set: {
          title: excluded("title"),
          company: excluded("company"),
          location: excluded("location"),
          countries: excluded("countries"),
          employmentType: excluded("employment_type"),
          department: excluded("department"),
          url: excluded("url"),
          platform: excluded("platform"),
          via: excluded("via"),
          applyUrl: excluded("apply_url"),
          description: excluded("description"),
          textKind: excluded("text_kind"),
          verification: excluded("verification"),
          verifiedAt: excluded("verified_at"),
          postedOn: excluded("posted_on"),
          deadline: excluded("deadline"),
          sponsorship: excluded("sponsorship"),
          requirements: excluded("requirements"),
          dedupeKey: excluded("dedupe_key"),
          lastSeenAt: excluded("last_seen_at"),
          closedAt: sql`null`,
        },
      });
  }
}
export const storeRow = (row: PostingRow): Promise<void> => storeRows([row]);

/** Marks these vacancies of one source as closed and says how many were still open. They stay, because people may have saved them. */
export async function closeMissing(source: { adapter: SourceAdapter; board: string }, externalIds: string[], more?: SQL): Promise<number> {
  let closed = 0;
  for (let i = 0; i < externalIds.length; i += 500) {
    const rows = await db()
      .update(postings)
      .set({ closedAt: new Date() })
      .where(and(eq(postings.adapter, source.adapter), eq(postings.board, source.board), inArray(postings.externalId, externalIds.slice(i, i + 500)), isNull(postings.closedAt), more))
      .returning({ id: postings.id });
    closed += rows.length;
  }
  return closed;
}

type Check = { ok: true; openRoles: number } | { ok: false; problem: string };
/** The latest state of a source. A failure leaves the number of open roles as it was. */
export async function saveCheck({ adapter, board, company }: { adapter: SourceAdapter; board: string; company: string }, check: Check): Promise<void> {
  const values = { company, problem: null, ...check, checkedAt: new Date() };
  await db().insert(sourceChecks).values({ adapter, board, ...values }).onConflictDoUpdate({ target: [sourceChecks.adapter, sourceChecks.board], set: values });
}

/** The log helps to trace a failure. It must never cause one. */
export async function logQuietly(entry: Parameters<typeof logSync>[0]): Promise<void> {
  try {
    await logSync(entry);
  } catch (error) {
    console.error("discovery: writing the log failed", error instanceof Error ? error.name : "unknown");
  }
}

async function refreshBoard(board: Board, reader: Reader, getRegister: () => Promise<Register | null>): Promise<BoardReport> {
  const where = and(eq(postings.adapter, board.adapter), eq(postings.board, board.board));
  const report: BoardReport = { adapter: board.adapter, board: board.board, ok: true, problem: null, listed: 0, stored: 0, closed: 0, finished: true };
  const fail = async (problem: string): Promise<BoardReport> => {
    await saveCheck(board, { ok: false, problem });
    return { ...report, ok: false, problem };
  };

  const feed = await readBoard(board, reader);
  if (!feed.ok) {
    // It was this run that ran out of time, so nothing is known about the board and nothing is written.
    if (reader.timeLeft() < 1000) return { ...report, ok: false, problem: feed.problem, finished: false };
    return fail(feed.problem);
  }
  const today = todayIn("UTC", new Date());
  const source: VacancySource = { ...board, platform: board.adapter === "arbeitnow" ? "company" : board.adapter, via: "feed" };
  report.listed = feed.postings.length;
  const stored = new Map(
    (await db().select({ externalId: postings.externalId, description: postings.description, sponsorship: postings.sponsorship, readOn: readOnOf }).from(postings).where(where)).map((r): [string, Stored] => [r.externalId, r]),
  );

  const rows: PostingRow[] = [];
  const kept = new Set<string>();
  /** Still listed but not read this time. They must be neither stored nor dropped. */
  const unread = new Set<string>();
  let misses = 0;
  let rereads = 0;
  for (const posting of feed.postings) {
    const countries = countriesOf(posting.places);
    if (kept.has(posting.externalId) || !looksRelevant({ ...posting, countries })) continue;
    const before = stored.get(posting.externalId);
    let text = { description: posting.description ?? "", readOn: today };
    const describe = adapters[board.adapter].describe;
    if (posting.description === null && describe) {
      const known = before?.description ? { description: before.description, readOn: before.readOn } : null;
      const due = !known || (daysBetween(known.readOn, today) >= REREAD_DAYS && rereads < REREADS_PER_BOARD);
      let answered = false;
      let fresh = "";
      if (due && misses < 3 && reader.timeLeft() >= LEAST_MS) {
        if (known) rereads++;
        try {
          fresh = await describe(board, posting, reader);
          answered = true;
          misses = 0;
        } catch (error) {
          if (!(error instanceof SourceProblem)) throw error;
          if (!error.gone) misses++;
        }
      } else if (!known && reader.timeLeft() < LEAST_MS) report.finished = false;
      // A page that is gone or blank says nothing about the vacancy. What was read before stays, with its own date.
      if (!fresh && !known) {
        if (!answered) unread.add(posting.externalId);
        continue;
      }
      if (!fresh) text = known!;
      else text.description = fresh;
    }
    if (!text.description) continue;
    const row = await toRow(source, posting, text, before, getRegister);
    if (!row) continue;
    kept.add(posting.externalId);
    rows.push(row);
  }

  await storeRows(rows);
  report.stored = rows.length;

  const listed = new Set(feed.postings.map((p) => p.externalId));
  if (feed.covers !== null) {
    report.closed = await closeMissing(
      board,
      [...stored.keys()].filter((id) => !listed.has(id)),
      feed.covers === "all" ? undefined : sql`${postings.postedOn} > ${feed.covers}`,
    );
  }
  // Still listed by the employer, but retitled or no longer what this app keeps. The row stays, because people may have
  // saved or dismissed it, and it opens again if it fits again.
  report.closed += await closeMissing(board, [...stored.keys()].filter((id) => listed.has(id) && !kept.has(id) && !unread.has(id)));

  if (misses >= 3) return fail("The list was read, but the source stopped answering for single vacancies.");
  if (report.finished) await saveCheck(board, { ok: true, openRoles: rows.length });
  return report;
}

/** "Visa requires three days in the office" is about the employer of that name. It is written differently while the rules read it, and put back. */
const NAMED_VISA = /\bVisa\b(?! (sponsor|requirement|status|holder|applica|support|waiver|type|restrict|category|process))/g;
function sponsorshipIn(company: string, description: string, source: Parameters<typeof readSponsorship>[1]): Sponsorship {
  if (company !== "Visa") return readSponsorship(description, source);
  const found = readSponsorship(description.replace(NAMED_VISA, "Vysa"), source);
  return { ...found, evidence: found.evidence.map((e) => ({ ...e, excerpt: e.excerpt.replaceAll("Vysa", "Visa") })) };
}

/** A vacancy whose full text was read, as it is stored. Null when the text asks for more experience than this app is about. */
export async function toRow(
  source: VacancySource,
  posting: FeedPosting & { deadline?: string | null },
  { description, readOn }: { description: string; readOn: string },
  before: { sponsorship: Sponsorship } | undefined,
  getRegister: GetRegister,
): Promise<PostingRow | null> {
  const now = new Date();
  const today = todayIn("UTC", now);
  const countries = countriesOf(posting.places);
  const requirements = toStored(findRequirements(description));
  if (careerStage(posting.title, yearsAsked(requirements)) === "senior") return null;
  const company = posting.company ?? source.company;
  let sponsorship = sponsorshipIn(company, description, { sourceName: `Vacancy at ${company}`.slice(0, 120), url: posting.url, postedOn: posting.postedOn, checkedOn: readOn, countries });
  if (source.ukRegisterName && countries.includes("GB") && sponsorship.status === "unknown") {
    const register = await getRegister();
    // The register was out of reach today, so what it said last time stands, with its own dates.
    if (!register && before?.sponsorship.status === "possible") sponsorship = before.sponsorship;
    const entry = register?.entries.find((e) => registerKey(e.name) === registerKey(source.ukRegisterName!)) ?? null;
    if (register) sponsorship = withRegister(sponsorship, entry, register, today, countries);
  }
  const kept: StoredRequirements = { ...withWrittenLanguage(requirements, description), readOn, writtenIn: textLanguage(description) };
  const location = [...new Set(posting.places.map((p) => p.text.trim()).filter(Boolean))].join("; ").slice(0, 300) || null;
  return {
    adapter: source.adapter,
    board: source.board,
    externalId: posting.externalId,
    title: posting.title,
    company,
    location,
    countries,
    employmentType: posting.employmentType,
    department: posting.department,
    url: posting.url,
    platform: source.platform,
    via: source.via,
    applyUrl: posting.url,
    textKind: "full",
    verification: "verified",
    verifiedAt: now,
    description: description.slice(0, MAX_DESCRIPTION),
    postedOn: posting.postedOn,
    deadline: posting.deadline ?? null,
    sponsorship,
    requirements: kept,
    dedupeKey: (roleKey({ company, title: posting.title, location }) ?? keyOf(source)).slice(0, 500),
    lastSeenAt: now,
  };
}

/** Never read first, then the longest ago. */
export async function stalestFirst<T extends { adapter: SourceAdapter; board: string }>(boards: T[]): Promise<{ board: T; checkedAt: Date | null }[]> {
  const checks = new Map((await db().select().from(sourceChecks)).map((c) => [keyOf(c), c.checkedAt]));
  return boards.map((board) => ({ board, checkedAt: checks.get(keyOf(board)) ?? null })).sort((a, b) => (a.checkedAt?.getTime() ?? 0) - (b.checkedAt?.getTime() ?? 0));
}

/** One line of boards per system, side by side, so that no host gets two requests at once. */
async function readInLanes(boards: Board[], { until, reader: options = {} }: Omit<RefreshOptions, "boards">): Promise<RefreshReport> {
  const register = registerLoader(
    boards.flatMap((b) => b.ukRegisterName ?? []),
    { ...options, until },
  );
  const reports: BoardReport[] = [];
  let waiting = 0;
  await Promise.all(
    [...new Set(boards.map((b) => b.adapter))].map(async (adapter) => {
      const reader = createReader({ ...options, until });
      for (const board of boards.filter((b) => b.adapter === adapter)) {
        if (reader.timeLeft() < LEAST_MS) {
          waiting++;
          continue;
        }
        const started = Date.now();
        let report: BoardReport;
        try {
          report = await refreshBoard(board, reader, register.get);
        } catch (error) {
          // One board's trouble with the database must not stop the others.
          console.error(`discovery: storing ${keyOf(board)} failed`, error instanceof Error ? error.name : "unknown");
          report = { adapter, board: board.board, ok: false, problem: "Its vacancies could not be stored.", listed: 0, stored: 0, closed: 0, finished: false };
        }
        reports.push(report);
        const { ok, problem, listed, stored, closed } = report;
        await logQuietly({ adapter, board: board.board, ok, problem, listed, stored, closed, tookMs: Date.now() - started });
      }
    }),
  );
  return { boards: reports, waiting, registerDate: (await register.peek())?.date ?? null };
}

export async function refreshSources({ boards = BOARDS, ...options }: RefreshOptions): Promise<RefreshReport> {
  return readInLanes(
    (await stalestFirst(boards)).map((b) => b.board),
    options,
  );
}

const ON_REQUEST_BOARDS = 4;
const ON_REQUEST_MS = 25_000;
/** A row of its own in the table of checks. It holds the time of the last request, so no board has to lend its date. */
const REQUEST_LOCK = "(last request)";

/** A person asks for new roles. Reads the few boards that were read longest ago, and at most once in ten minutes for everyone together. */
export async function requestRefresh(_user: CurrentUser, { boards = BOARDS, lock = REQUEST_LOCK, ...options }: Partial<RefreshOptions> & { lock?: string } = {}): Promise<{ checked: number; failed: number }> {
  const order = await stalestFirst(boards);
  const newest = order.reduce<Date | null>((max, b) => (b.checkedAt && (!max || b.checkedAt > max) ? b.checkedAt : max), null);
  const tooEarly = (at: Date) => {
    const minutes = Math.max(1, Math.ceil((at.getTime() - Date.now()) / 60_000));
    return new UserError(`The sources were checked a moment ago. You can check again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`);
  };
  const next = nextRefreshAt(newest);
  if (next) throw tooEarly(next);

  // Two people pressing at once: the row changes for the first one only.
  const now = new Date();
  const [claimed] = await db()
    .insert(sourceChecks)
    .values({ adapter: "greenhouse", board: lock, company: "", ok: true, checkedAt: now })
    .onConflictDoUpdate({
      target: [sourceChecks.adapter, sourceChecks.board],
      set: { checkedAt: now },
      setWhere: lte(sourceChecks.checkedAt, new Date(now.getTime() - REFRESH_PAUSE_MINUTES * 60_000)),
    })
    .returning({ board: sourceChecks.board });
  if (!claimed) throw tooEarly(nextRefreshAt(now, now)!);

  const chosen = order.slice(0, ON_REQUEST_BOARDS).map((b) => b.board);
  const report = await readInLanes(chosen, { until: now.getTime() + ON_REQUEST_MS, ...options });
  const read = report.boards.filter((b) => b.finished);
  return { checked: read.filter((b) => b.ok).length, failed: read.filter((b) => !b.ok).length };
}
