import "server-only";
import { sql } from "drizzle-orm";
import { db, postings } from "@/db";
import type { FeedPlace } from "@/lib/discovery/types";
import { parseJobPage } from "@/lib/jobs/parse";
import { SourceProblem, type Reader } from "../http";

/*
 * Stands in for three functions that the layer for employers' own sites is building. When they are there, this file becomes:
 *   export { storeRows, type PostingRow as Row } from "../refresh";
 *   export { isAllowed } from "../robots";
 *   export { readJobPage, type JobPage } from "@/lib/discovery/job-page";
 */

export type Row = typeof postings.$inferInsert;
const ROWS_PER_WRITE = 25;

/** Adds the records, or brings those already there up to date. What was closed is open again. */
export async function storeRows(rows: Row[]): Promise<void> {
  const excluded = (name: string) => sql.raw(`excluded.${name}`);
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

const rules = new WeakMap<Reader, Map<string, Promise<string | null>>>();

/** Whether the site's robots.txt lets this app read the address. A site whose rules cannot be read is left alone. */
export async function isAllowed(address: string, reader: Reader): Promise<boolean> {
  const url = new URL(address);
  const known = rules.get(reader) ?? rules.set(reader, new Map()).get(reader)!;
  const text = await (known.get(url.origin) ??
    known
      .set(
        url.origin,
        reader.text(`${url.origin}/robots.txt`).catch((error: unknown) => {
          if (error instanceof SourceProblem) return error.gone ? "" : null;
          throw error;
        }),
      )
      .get(url.origin)!);
  if (text === null) return false;
  const groups: { agents: string[]; lines: [allow: boolean, path: string][] }[] = [];
  let open = false;
  for (const raw of text.split(/\r?\n/)) {
    const [, field = "", value = ""] = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(raw) ?? [];
    const key = field.toLowerCase();
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], lines: [] });
      groups.at(-1)!.agents.push(value.trim().toLowerCase());
      open = true;
    } else if (key === "allow" || key === "disallow") {
      open = false;
      if (value.trim()) groups.at(-1)?.lines.push([key === "allow", value.trim()]);
    }
  }
  const mine = groups.filter((g) => g.agents.some((a) => a !== "*" && "masterprepcareer".includes(a)));
  const lines = (mine.length ? mine : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.lines);
  const path = url.pathname + url.search;
  const matches = (pattern: string) => new RegExp(`^${pattern.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\$(?!$)/g, "\\$")}`).test(path);
  const best = lines.filter(([, p]) => matches(p)).sort((a, b) => b[1].length - a[1].length || Number(b[0]) - Number(a[0]))[0];
  return best?.[0] ?? true;
}

export type JobPage = {
  title: string;
  company: string | null;
  places: FeedPlace[];
  employmentType: string | null;
  department: string | null;
  postedOn: string | null;
  deadline: string | null;
  description: string;
  url: string;
};

/** The one vacancy a page describes, or null. */
export function readJobPage(html: string, url: string): JobPage | null {
  if (!/JobPosting/.test(html)) return null;
  const { draft, problem } = parseJobPage(html, url);
  if (problem || !draft.title) return null;
  const { title, company, location, employmentType, postedOn, deadline, description } = draft;
  return { title, company, places: location ? [{ text: location, country: null }] : [], employmentType, department: null, postedOn, deadline, description, url };
}
