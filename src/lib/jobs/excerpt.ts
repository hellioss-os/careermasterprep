import type { TextKind } from "@/lib/domain/discovery";

/** Where the full text of a vacancy can be read when the app holds only an excerpt. */
export type ExcerptFrom = { site: string; href: string | null };

/** Shorter than this and it is an excerpt again, not the vacancy. */
export const LEAST_FULL_TEXT = 200;
/** A search index shows a few sentences at most. */
const LONGEST_EXCERPT = 1200;

/**
 * Whether the saved job holds only the few words of a search index. A text the person pasted or typed themselves counts
 * as the full one, whatever its length.
 */
export function onlyExcerpt(job: { source: "url" | "text" | "manual"; description: string }, posting: { textKind: TextKind; description: string } | null): boolean {
  if (posting?.textKind !== "snippet") return false;
  if (!job.description) return true;
  return job.source === "url" && (job.description === posting.description || job.description.length <= LONGEST_EXCERPT);
}
