import type { Posting } from "@/db/schema";
import type { Sponsorship, SponsorshipClass } from "./mobility";

/** How the app reads a source. "careers" is an employer's own site, read through its sitemap. "search" is a search index. */
export const SOURCE_ADAPTERS = ["greenhouse", "lever", "ashby", "smartrecruiters", "arbeitnow", "careers", "search"] as const;
export type SourceAdapter = (typeof SOURCE_ADAPTERS)[number];

/** Where a vacancy is published. This is what people recognise and filter by. */
export const PLATFORMS = ["company", "workday", "greenhouse", "lever", "ashby", "smartrecruiters", "linkedin", "indeed", "glassdoor", "glints", "jobstreet"] as const;
export type Platform = (typeof PLATFORMS)[number];
export const PLATFORM_LABELS: Record<Platform, string> = {
  company: "Employer website", workday: "Workday", greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters",
  linkedin: "LinkedIn", indeed: "Indeed", glassdoor: "Glassdoor", glints: "Glints", jobstreet: "JobStreet",
};
/** Job boards that do not let other apps read their pages. The app never requests them. It knows them only from a search index. */
export const SEARCH_ONLY = ["linkedin", "indeed", "glassdoor", "glints", "jobstreet"] as const satisfies readonly Platform[];
export type SearchOnlyPlatform = (typeof SEARCH_ONLY)[number];

/** How the app came to know a vacancy. */
export type FoundVia = "feed" | "sitemap" | "search";
/** "verified": the employer's own page or feed was read and the vacancy was open. "unverified": only a search index names it. */
export type Verification = "verified" | "unverified";
/** "snippet": only the few words a search index shows are known, so nothing may be concluded from what they leave out. */
export type TextKind = "full" | "snippet";

/** Order of the list: stated sponsorship, then places where the person may already work, then unproven, then ruled out. */
export type RecommendationGroup = "open_to_you" | "sponsored" | "unverified" | "excluded";

export type GraduationFit = { verdict: "fits" | "does_not_fit" | "not_stated"; /** The words of the vacancy, when it has any. */ quote: string | null };

export type Recommendation = {
  posting: Pick<
    Posting,
    | "id" | "title" | "company" | "location" | "countries" | "url" | "adapter" | "postedOn" | "firstSeenAt" | "lastSeenAt"
    | "platform" | "via" | "applyUrl" | "employmentType" | "textKind" | "verification" | "verifiedAt" | "deadline"
  >;
  /** The same vacancy on other platforms. The one in `posting` is the employer's own whenever there is one. */
  alsoOn: { platform: Platform; url: string; lastSeenAt: Date }[];
  /** The same role, with the same text, where the employer lists it once for each place. Each has its own page. */
  otherPlaces: { place: string | null; url: string }[];
  group: RecommendationGroup;
  sponsorship: Sponsorship;
  graduation: GraduationFit;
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

/**
 * working: read as planned. partial: some of it, or only through a search index. needs_setup: a key is missing.
 * failing: the last attempts failed. One platform never affects another.
 */
export type PlatformState = "working" | "partial" | "needs_setup" | "failing" | "not_read_yet";
export type PlatformStatus = { platform: Platform; state: PlatformState; /** What this means, in one or two plain sentences. */ note: string; openRoles: number; checkedAt: Date | null; problem: string | null };

export const SORT_ORDERS = ["fit", "newest"] as const;
export type RecommendationFilters = {
  countries: string[];
  group: RecommendationGroup | "all";
  /** Words of the role. */
  q: string;
  company: string;
  place: string;
  platforms: Platform[];
  sponsorship: SponsorshipClass[];
  /** "fits": hide those whose stated graduation window or level rules the person out. */
  graduation: "any" | "fits";
  days: number | null;
  sort: (typeof SORT_ORDERS)[number];
  page: number;
};
export const NO_FILTERS: RecommendationFilters = { countries: [], group: "all", q: "", company: "", place: "", platforms: [], sponsorship: [], graduation: "any", days: null, sort: "fit", page: 1 };

export type RecommendationPage = {
  items: Recommendation[];
  total: number;
  counts: Record<RecommendationGroup, number>;
  /** When any source was last read. Null before the first refresh. */
  refreshedAt: Date | null;
  sources: SourceStatus[];
  platforms: PlatformStatus[];
};
