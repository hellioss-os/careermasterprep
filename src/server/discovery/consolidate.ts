import "server-only";
import { and, eq, gte, isNull, or, sql } from "drizzle-orm";
import { db, postings } from "@/db";
import { findLeaders, type Vacancy } from "@/lib/discovery/identity";

/** Closed records follow the open one for this long, so that what people saved or dismissed stays with the vacancy. */
const CLOSED_DAYS = 120;

/** The employer's own page, then its feed, then a feed of many employers, then a search result. */
const rankOf = (r: { adapter: string; textKind: string }) => (r.adapter === "careers" ? 0 : r.adapter === "search" ? (r.textKind === "full" ? 0 : 3) : r.adapter === "arbeitnow" ? 2 : 1);

/**
 * Links the records of one vacancy to the one that stands for it, and undoes links that no longer hold. With ids, only
 * the vacancies those records belong to are written. Returns how many records changed.
 */
export async function consolidate(ids?: string[]): Promise<number> {
  if (ids && !ids.length) return 0;
  const records = await db()
    .select({
      id: postings.id, company: postings.company, title: postings.title, location: postings.location, countries: postings.countries, adapter: postings.adapter, board: postings.board, textKind: postings.textKind,
      open: sql<boolean>`${postings.closedAt} is null`, firstSeenAt: postings.firstSeenAt, duplicateOf: postings.duplicateOf,
    })
    .from(postings)
    .where(or(isNull(postings.closedAt), gte(postings.closedAt, new Date(Date.now() - CLOSED_DAYS * 86_400_000))));
  const leaders = findLeaders(
    records.map((r): Vacancy => ({ id: r.id, company: r.company, title: r.title, location: r.location, countries: r.countries, source: `${r.adapter}/${r.board}`, rank: rankOf(r), open: r.open, firstSeen: r.firstSeenAt.getTime() })),
  );
  const asked = ids && new Set(ids);
  // A vacancy is affected when it holds, held or will hold one of the records asked for.
  const groups = asked && new Set(records.filter((r) => asked.has(r.id)).flatMap((r) => [r.id, r.duplicateOf, leaders.get(r.id)]));
  const changed = records.filter((r) => {
    const next = leaders.get(r.id) ?? null;
    return next !== r.duplicateOf && (!groups || groups.has(r.id) || groups.has(r.duplicateOf ?? r.id) || groups.has(next ?? r.id));
  });
  if (!changed.length) return 0;
  const pairs = JSON.stringify(changed.map((r) => ({ id: r.id, leader: leaders.get(r.id) ?? null })));
  // One statement, so that nobody sees half of it. A leader that closed in the meantime is not linked to.
  await db().execute(sql`
    update ${postings} as p set duplicate_of = l.id
    from jsonb_to_recordset(${pairs}::jsonb) as c(id uuid, leader uuid)
    left join ${postings} as l on l.id = c.leader and l.closed_at is null
    where p.id = c.id`);
  return changed.length;
}

/** The record that stands for a vacancy, by the id of any of its records. */
export async function leaderOf(postingId: string) {
  const [row] = await db()
    .select()
    .from(postings)
    .where(eq(postings.id, sql`(select coalesce(l.id, p.id) from ${postings} p left join ${postings} l on l.id = p.duplicate_of where p.id = ${postingId}::uuid)`));
  return row ?? null;
}

/** For queries: this record stands for its vacancy. */
export const isLeader = and(isNull(postings.duplicateOf), isNull(postings.closedAt));
