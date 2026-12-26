import "server-only";
import { and, eq, inArray, sql } from "drizzle-orm";
import { BOARDS } from "@/content/sources/boards";
import { db, postings, sourceChecks } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { todayIn } from "@/lib/dates";
import { countriesOf } from "@/lib/discovery/countries";
import { nextRefreshAt } from "@/lib/discovery/page";
import { findRegisterFile, parseRegister, registerKey } from "@/lib/discovery/register";
import { careerStage, looksRelevant, yearsAsked } from "@/lib/discovery/select";
import { readSponsorship, withRegister, type Register } from "@/lib/discovery/sponsorship";
import type { Board, FeedPosting } from "@/lib/discovery/types";
import { withWrittenLanguage } from "@/lib/discovery/written-language";
import type { Sponsorship } from "@/lib/domain/mobility";
import { UserError } from "@/lib/errors";
import { roleKey } from "@/lib/jobs/links";
import { findRequirements, toStored } from "@/lib/jobs/requirements";
import { adapters, readBoard } from "./adapters";
import { createReader, SourceProblem, type Reader, type ReaderOptions } from "./http";

const MAX_DESCRIPTION = 20_000;
const ROWS_PER_WRITE = 25;
/** Not worth starting another board with less than this left. */
const LEAST_MS = 5000;
const REGISTER_PAGE = "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers";

export type BoardReport = { adapter: string; board: string; ok: boolean; problem: string | null; listed: number; stored: number; closed: number; /** False when time ran out part way. It is then first in line next time. */ finished: boolean };
export type RefreshReport = { boards: BoardReport[]; waiting: number; registerDate: string | null };
export type RefreshOptions = {
  boards?: Board[];
  /** Time to stop, as Date.now() milliseconds. */
  until: number;
  reader?: ReaderOptions;
};

const keyOf = (b: { adapter: string; board: string }) => `${b.adapter}/${b.board}`;

/** Read once in a run, and only when a vacancy needs it. Null when the register could not be read. */
function registerLoader(boards: Board[], options: ReaderOptions) {
  let loaded: Promise<Register | null> | undefined;
  const load = async (): Promise<Register | null> => {
    const reader = createReader(options);
    try {
      const file = findRegisterFile(await reader.text(REGISTER_PAGE));
      const entries = file && parseRegister(await reader.text(file.url), boards.flatMap((b) => b.ukRegisterName ?? []));
      return entries ? { url: REGISTER_PAGE, date: file.date, entries } : null;
    } catch (error) {
      if (error instanceof SourceProblem) return null;
      throw error;
    }
  };
  return { get: () => (loaded ??= load()), peek: () => loaded ?? Promise.resolve(null) };
}

type Stored = { id: string; externalId: string; description: string; sponsorship: Sponsorship };
type Row = typeof postings.$inferInsert;

async function refreshBoard(board: Board, reader: Reader, getRegister: () => Promise<Register | null>): Promise<BoardReport> {
  const where = and(eq(postings.adapter, board.adapter), eq(postings.board, board.board));
  const report: BoardReport = { adapter: board.adapter, board: board.board, ok: true, problem: null, listed: 0, stored: 0, closed: 0, finished: true };
  const fail = async (problem: string): Promise<BoardReport> => {
    const check = { ok: false, problem, checkedAt: new Date() };
    await db()
      .insert(sourceChecks)
      .values({ adapter: board.adapter, board: board.board, company: board.company, ...check })
      .onConflictDoUpdate({ target: [sourceChecks.adapter, sourceChecks.board], set: { company: board.company, ...check } });
    return { ...report, ok: false, problem };
  };

  const feed = await readBoard(board, reader);
  if (!feed.ok) return fail(feed.problem);
  const now = new Date();
  const today = todayIn("UTC", now);
  report.listed = feed.postings.length;
  const stored = new Map(
    (await db().select({ id: postings.id, externalId: postings.externalId, description: postings.description, sponsorship: postings.sponsorship }).from(postings).where(where)).map((r): [string, Stored] => [r.externalId, r]),
  );

  const rows: Row[] = [];
  const kept = new Set<string>();
  /** Still listed but not read this time. They must be neither stored nor dropped. */
  const unread = new Set<string>();
  let misses = 0;
  for (const posting of feed.postings) {
    const countries = countriesOf(posting.places);
    if (kept.has(posting.externalId) || !looksRelevant({ ...posting, countries })) continue;
    let description = posting.description;
    if (description === null) {
      description = stored.get(posting.externalId)?.description ?? null;
      const describe = adapters[board.adapter].describe;
      if (description === null && describe) {
        if (reader.timeLeft() < LEAST_MS) report.finished = false;
        if (!report.finished || misses >= 3) {
          unread.add(posting.externalId);
          continue;
        }
        try {
          description = await describe(board, posting, reader);
          misses = 0;
        } catch (error) {
          if (!(error instanceof SourceProblem)) throw error;
          misses++;
          unread.add(posting.externalId);
          continue;
        }
      }
    }
    const row = await toRow(board, posting, description ?? "", countries, stored.get(posting.externalId), getRegister, now, today);
    if (!row) continue;
    kept.add(posting.externalId);
    rows.push(row);
  }

  for (let i = 0; i < rows.length; i += ROWS_PER_WRITE) {
    const excluded = (name: string) => sql.raw(`excluded.${name}`);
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
          description: excluded("description"),
          postedOn: excluded("posted_on"),
          sponsorship: excluded("sponsorship"),
          requirements: excluded("requirements"),
          dedupeKey: excluded("dedupe_key"),
          lastSeenAt: excluded("last_seen_at"),
          closedAt: sql`null`,
        },
      });
  }
  report.stored = rows.length;

  const listed = new Set(feed.postings.map((p) => p.externalId));
  const gone = [...stored.keys()].filter((id) => !listed.has(id));
  if (gone.length && feed.covers !== null) {
    const closed = await db()
      .update(postings)
      .set({ closedAt: now })
      .where(and(where, inArray(postings.externalId, gone), sql`${postings.closedAt} is null`, feed.covers === "all" ? undefined : sql`${postings.postedOn} > ${feed.covers}`))
      .returning({ id: postings.id });
    report.closed = closed.length;
  }
  // Still open, but no longer something this app keeps: it was retitled, or the selection rules changed.
  const unwanted = [...stored.keys()].filter((id) => listed.has(id) && !kept.has(id) && !unread.has(id));
  if (unwanted.length) await db().delete(postings).where(and(where, inArray(postings.externalId, unwanted)));

  if (misses >= 3) return fail("The list was read, but the source stopped answering for single vacancies.");
  if (report.finished) {
    const check = { company: board.company, ok: true, problem: null, openRoles: rows.length, checkedAt: now };
    await db()
      .insert(sourceChecks)
      .values({ adapter: board.adapter, board: board.board, ...check })
      .onConflictDoUpdate({ target: [sourceChecks.adapter, sourceChecks.board], set: check });
  }
  return report;
}

async function toRow(board: Board, posting: FeedPosting, description: string, countries: string[], before: Stored | undefined, getRegister: () => Promise<Register | null>, now: Date, today: string): Promise<Row | null> {
  const requirements = toStored(findRequirements(description));
  if (careerStage(posting.title, yearsAsked(requirements)) === "senior") return null;
  const company = posting.company ?? board.company;
  let sponsorship = readSponsorship(description, { sourceName: `Vacancy at ${company}`.slice(0, 120), url: posting.url, postedOn: posting.postedOn, checkedOn: today, countries });
  if (board.ukRegisterName && countries.includes("GB") && sponsorship.status === "unknown") {
    const register = await getRegister();
    // The register was out of reach today, so what it said last time stands, with its own dates.
    if (!register && before?.sponsorship.status === "possible") sponsorship = before.sponsorship;
    const entry = register?.entries.find((e) => registerKey(e.name) === registerKey(board.ukRegisterName!)) ?? null;
    if (register) sponsorship = withRegister(sponsorship, entry, register, today, countries);
  }
  const location = [...new Set(posting.places.map((p) => p.text.trim()).filter(Boolean))].join("; ").slice(0, 300) || null;
  return {
    adapter: board.adapter,
    board: board.board,
    externalId: posting.externalId,
    title: posting.title,
    company,
    location,
    countries,
    employmentType: posting.employmentType,
    department: posting.department,
    url: posting.url,
    description: description.slice(0, MAX_DESCRIPTION),
    postedOn: posting.postedOn,
    sponsorship,
    requirements: withWrittenLanguage(requirements, description),
    dedupeKey: (roleKey({ company, title: posting.title, location }) ?? keyOf(board)).slice(0, 500),
    lastSeenAt: now,
  };
}

/** Never read first, then the longest ago. */
async function stalestFirst(boards: Board[]): Promise<{ board: Board; checkedAt: Date | null }[]> {
  const checks = new Map((await db().select().from(sourceChecks)).map((c) => [keyOf(c), c.checkedAt]));
  return boards.map((board) => ({ board, checkedAt: checks.get(keyOf(board)) ?? null })).sort((a, b) => (a.checkedAt?.getTime() ?? 0) - (b.checkedAt?.getTime() ?? 0));
}

/** One line of boards per system, side by side, so that no host gets two requests at once. */
async function readInLanes(boards: Board[], { until, reader: options = {} }: Omit<RefreshOptions, "boards">): Promise<RefreshReport> {
  const register = registerLoader(boards, { ...options, until });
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
        try {
          reports.push(await refreshBoard(board, reader, register.get));
        } catch (error) {
          // One board's trouble with the database must not stop the others.
          console.error(`discovery: storing ${keyOf(board)} failed`, error instanceof Error ? error.name : "unknown");
          reports.push({ adapter, board: board.board, ok: false, problem: "Its vacancies could not be stored.", listed: 0, stored: 0, closed: 0, finished: false });
        }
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

/** A person asks for new roles. Reads the few boards that were read longest ago, and at most once in ten minutes for everyone together. */
export async function requestRefresh(_user: CurrentUser, options: Partial<RefreshOptions> = {}): Promise<{ checked: number; failed: number }> {
  const order = await stalestFirst(options.boards ?? BOARDS);
  const newest = order.reduce<Date | null>((max, b) => (b.checkedAt && (!max || b.checkedAt > max) ? b.checkedAt : max), null);
  const tooEarly = (at: Date) => {
    const minutes = Math.max(1, Math.ceil((at.getTime() - Date.now()) / 60_000));
    return new UserError(`The sources were checked a moment ago. You can check again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`);
  };
  const next = nextRefreshAt(newest);
  if (next) throw tooEarly(next);

  const oldest = order.find((b) => b.checkedAt);
  if (oldest?.checkedAt) {
    // Two people pressing at once: the row changes for the first one only.
    const claimed = await db()
      .update(sourceChecks)
      .set({ checkedAt: new Date() })
      .where(and(eq(sourceChecks.adapter, oldest.board.adapter), eq(sourceChecks.board, oldest.board.board), sql`date_trunc('milliseconds', ${sourceChecks.checkedAt}) = date_trunc('milliseconds', ${oldest.checkedAt.toISOString()}::timestamptz)`))
      .returning({ board: sourceChecks.board });
    if (!claimed.length) throw tooEarly(nextRefreshAt(new Date())!);
  }
  const chosen = [...new Set([...(oldest ? [oldest] : []), ...order])].slice(0, ON_REQUEST_BOARDS).map((b) => b.board);
  const report = await readInLanes(chosen, { until: Date.now() + ON_REQUEST_MS, ...options });
  return { checked: report.boards.filter((b) => b.ok).length, failed: report.boards.filter((b) => !b.ok).length };
}
