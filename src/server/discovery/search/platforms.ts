import "server-only";
import { and, desc, eq, gte, isNull, notLike, sql } from "drizzle-orm";
import { BOARDS } from "@/content/sources/boards";
import { CAREER_SITES } from "@/content/sources/careers";
import { PLATFORM_ENTRIES } from "@/content/sources/platforms";
import { db, postings, sourceChecks, syncLog } from "@/db";
import { targetOf } from "@/lib/discovery/plan";
import { PLATFORMS, type Platform, type PlatformStatus, type SourceStatus } from "@/lib/domain/discovery";
import { searchReady } from "./provider";

type Reading = { ok: boolean; problem: string | null; at: Date };

/** One vacancy can be counted on several platforms here, because it is published on each of them. */
const countOpen = (since: Date) =>
  db().select({ platform: postings.platform, n: sql<number>`count(*)::int` }).from(postings).where(and(isNull(postings.closedAt), gte(postings.lastSeenAt, since))).groupBy(postings.platform);
const readSearches = () =>
  db().select({ board: syncLog.board, ok: syncLog.ok, problem: syncLog.problem, at: syncLog.createdAt }).from(syncLog).where(and(eq(syncLog.adapter, "search"), notLike(syncLog.board, "person:%"))).orderBy(desc(syncLog.createdAt)).limit(150);
const siteOf = new Map(CAREER_SITES.map((s) => [s.board, s.platform]));

/** What concerns every search alike, whatever platform it was about. */
const INDEX_DOWN = /did not accept the key|no credits/;

function ofIndex(platform: Platform, searches: (Reading & { board: string })[]): Pick<PlatformStatus, "state" | "checkedAt" | "problem"> {
  if (!searchReady()) return { state: "needs_setup", checkedAt: null, problem: "The search index has no key yet." };
  const mine = searches.filter((s) => targetOf(s.board) === platform);
  const last = mine[0];
  const newest = searches[0];
  if (newest && !newest.ok && INDEX_DOWN.test(newest.problem ?? "")) return { state: "failing", checkedAt: last?.at ?? null, problem: newest.problem };
  if (!last) return { state: "not_read_yet", checkedAt: null, problem: null };
  // Even when it works, an index shows only a part of a board.
  return mine.slice(0, 3).every((s) => !s.ok) ? { state: "failing", checkedAt: last.at, problem: last.problem } : { state: "partial", checkedAt: last.at, problem: null };
}

function ofReadings(readings: Reading[]): Pick<PlatformStatus, "state" | "checkedAt" | "problem"> {
  if (!readings.length) return { state: "not_read_yet", checkedAt: null, problem: null };
  const failed = readings.filter((r) => !r.ok);
  const checkedAt = readings.reduce((max, r) => (r.at > max ? r.at : max), readings[0]!.at);
  if (failed.length === readings.length) return { state: "failing", checkedAt, problem: failed[0]!.problem };
  const problem = failed.length ? `${failed.length} of ${readings.length} employers could not be read the last time.` : null;
  return { state: failed.length * 5 > readings.length ? "partial" : "working", checkedAt, problem };
}

/** Where every source stands, by employer and by platform. A failure shows only on the line it belongs to. */
export async function readStatus(since: Date): Promise<{ sources: SourceStatus[]; platforms: PlatformStatus[]; refreshedAt: Date | null }> {
  const [checks, open, searches] = await Promise.all([db().select().from(sourceChecks), countOpen(since), readSearches()]);
  const byBoard = new Map(checks.map((c) => [`${c.adapter}/${c.board}`, c]));
  const statusOf = (c: (typeof checks)[number]): SourceStatus => ({ adapter: c.adapter, board: c.board, company: c.company, ok: c.ok, problem: c.problem, openRoles: c.openRoles, checkedAt: c.checkedAt });
  const sources: SourceStatus[] = [
    ...[...BOARDS, ...CAREER_SITES].map(({ adapter, board, company }): SourceStatus => {
      const check = byBoard.get(`${adapter}/${board}`);
      return check ? { ...statusOf(check), company } : { adapter, board, company, ok: false, problem: "Not read yet.", openRoles: 0, checkedAt: null };
    }),
  ];

  const openOn = new Map(open.map((o) => [o.platform, o.n]));
  const read = (keep: (c: (typeof checks)[number]) => boolean): Reading[] => checks.filter((c) => c.company && keep(c)).map((c) => ({ ok: c.ok, problem: c.problem, at: c.checkedAt }));
  const onList = new Set(BOARDS.map((b) => `${b.adapter}/${b.board}`));
  const platforms = PLATFORMS.map((platform): PlatformStatus => {
    const { way, note } = PLATFORM_ENTRIES[platform];
    const known =
      way === "search"
        ? ofIndex(platform, searches)
        : way === "careers"
          ? ofReadings(read((c) => c.adapter === "careers" && siteOf.get(c.board) === platform))
          : ofReadings(read((c) => c.adapter === platform && onList.has(`${c.adapter}/${c.board}`)));
    return { platform, note, openRoles: openOn.get(platform) ?? 0, ...known };
  });
  const dates = [...sources.flatMap((s) => s.checkedAt ?? []), ...searches.filter((s) => s.ok).map((s) => s.at)];
  return { sources, platforms, refreshedAt: dates.reduce<Date | null>((max, d) => (!max || d > max ? d : max), null) };
}
