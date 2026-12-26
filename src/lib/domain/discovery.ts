import type { Posting } from "@/db/schema";
import type { Sponsorship } from "./mobility";

export const SOURCE_ADAPTERS = ["greenhouse", "lever", "ashby", "smartrecruiters", "arbeitnow"] as const;
export type SourceAdapter = (typeof SOURCE_ADAPTERS)[number];

/** Order of the list: places where the person may already work, then stated sponsorship, then unproven, then ruled out. */
export type RecommendationGroup = "open_to_you" | "sponsored" | "unverified" | "excluded";

export type Recommendation = {
  posting: Pick<Posting, "id" | "title" | "company" | "location" | "countries" | "url" | "adapter" | "postedOn" | "firstSeenAt" | "lastSeenAt">;
  group: RecommendationGroup;
  sponsorship: Sponsorship;
  /** Why it is in this group, in plain sentences. Exclusions quote the posting. */
  reasons: string[];
  /** Rule-based relevance to the person's targets, 0 to 100, and what it rests on. Null when no targets are set. */
  relevance: number | null;
  relevanceReasons: string[];
  savedJobId: string | null;
};

export type SourceStatus = {
  adapter: SourceAdapter;
  board: string;
  company: string;
  ok: boolean;
  /** Plain reason when it failed. */
  problem: string | null;
  openRoles: number;
  checkedAt: Date | null;
};

export type RecommendationFilters = { countries: string[]; group: RecommendationGroup | "all"; q: string; days: number | null; page: number };
export type RecommendationPage = {
  items: Recommendation[];
  total: number;
  counts: Record<RecommendationGroup, number>;
  /** When any source was last read. Null before the first refresh. */
  refreshedAt: Date | null;
  sources: SourceStatus[];
};
