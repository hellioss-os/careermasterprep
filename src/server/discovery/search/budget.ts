import "server-only";
import { createHash } from "node:crypto";
import { and, count, eq, gte, notLike, sql } from "drizzle-orm";
import { db, syncLog } from "@/db";
import { env } from "@/lib/env";

/** Marks a person's own request. It holds no name or id, only a value that is the same for the same person. */
const PERSON = "person:";
const DAY_MS = 86_400_000;
const LOCK = 7_203_114;

const isSearch = and(eq(syncLog.adapter, "search"), notLike(syncLog.board, `${PERSON}%`));

export async function searchesLeft(): Promise<number> {
  const [row] = await db()
    .select({ n: count() })
    .from(syncLog)
    .where(and(isSearch, gte(syncLog.createdAt, new Date(Date.now() - DAY_MS))));
  return Math.max(0, env().SEARCH_DAILY_LIMIT - (row?.n ?? 0));
}

/** Writes the line first and counts in the same step, so that requests at the same moment cannot pass the limit together. */
async function claim(board: string, counted: ReturnType<typeof sql>, limit: number, first: { ok: boolean; problem: string | null }): Promise<string | null> {
  const id = crypto.randomUUID();
  const [, added] = await db().batch([
    db().execute(sql`select pg_advisory_xact_lock(${LOCK})`),
    db().execute<{ id: string }>(sql`
      insert into sync_log (id, adapter, board, ok, problem)
      select ${id}::uuid, 'search', ${board.slice(0, 300)}, ${first.ok}, ${first.problem}
      where (select count(*) from sync_log where adapter = 'search' and created_at > now() - interval '24 hours' and ${counted}) < ${limit}
      returning id`),
  ]);
  return added.rows.length ? id : null;
}

/** The right to make one search now, as the id of its line in the log. Null when the day's searches are used up. */
export const claimSearch = (query: string) => claim(query, sql`board not like ${`${PERSON}%`}`, env().SEARCH_DAILY_LIMIT, { ok: false, problem: "The search was started and did not finish." });

export const finishSearch = (id: string, result: { ok: boolean; problem: string | null; listed: number; stored: number; closed: number; tookMs: number }) =>
  db().update(syncLog).set(result).where(eq(syncLog.id, id));

export const PERSON_SEARCHES = 5;
const markOf = (userId: string) => PERSON + createHash("sha256").update(`wider search\n${userId}`).digest("hex").slice(0, 32);
/** False when this person has used their own searches for the day. */
export async function claimPerson(userId: string): Promise<string | null> {
  const mark = markOf(userId);
  return claim(mark, sql`board = ${mark}`, PERSON_SEARCHES, { ok: true, problem: null });
}
/** Nothing was searched, so it does not count. */
export const returnPerson = (id: string) => db().delete(syncLog).where(eq(syncLog.id, id));
