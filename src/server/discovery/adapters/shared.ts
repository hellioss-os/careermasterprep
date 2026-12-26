import "server-only";
import { z } from "zod";
import type { Board, FeedPosting, FeedResult } from "@/lib/discovery/types";
import { htmlToText } from "@/lib/jobs/html";
import { oneLine } from "@/lib/jobs/text";
import { SourceProblem, type Reader } from "../http";

/** One applicant system. `read` gives every vacancy on a board; `describe` fetches a text the list leaves out. */
export type Adapter = {
  /** Shown as the source of a claim. */
  name: string;
  read: (board: Board, reader: Reader) => Promise<FeedResult>;
  describe?: (board: Board, posting: FeedPosting, reader: Reader) => Promise<string>;
};

/** Links are shown to people, so only web addresses pass. */
export const webUrl = z.url({ protocol: /^https?$/ }).max(2000);
export const line = (value: string | null | undefined, max = 200): string | null => oneLine(value ?? "").slice(0, max).trim() || null;
export const plain = (html: string): string => htmlToText(html);
/** The day a feed gives, or null. A feed never gets a date made up for it. */
export function dayOf(value: string | number | null | undefined): string | null {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) return value.slice(0, 10);
  if (typeof value !== "number" || !(value > 0)) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString().slice(0, 10);
}

/** Checks each vacancy alone, so that one odd entry does not cost the whole board. */
export function collect<T>(items: unknown[], schema: z.ZodType<T>, toPosting: (item: T) => FeedPosting): FeedResult {
  const postings: FeedPosting[] = [];
  let unreadable = 0;
  for (const item of items) {
    const parsed = schema.safeParse(item);
    if (parsed.success) postings.push(toPosting(parsed.data));
    else unreadable++;
  }
  if (unreadable && !postings.length) throw new SourceProblem("The source has changed its format, so its vacancies could not be read.");
  return { ok: true, postings, covers: unreadable ? null : "all" };
}

/** The list inside an answer, or a plain statement that the format is not the documented one. */
export function parseAnswer<T>(schema: z.ZodType<T>, answer: unknown): T {
  const parsed = schema.safeParse(answer);
  if (!parsed.success) throw new SourceProblem("The source has changed its format, so its vacancies could not be read.");
  return parsed.data;
}
