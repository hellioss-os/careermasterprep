import type { Platform, SourceAdapter } from "@/lib/domain/discovery";
import type { JobRequirements } from "@/lib/domain/fit";
import type { Market } from "@/lib/domain/mobility";

export const SECTORS = ["consulting", "technology", "finance", "consumer goods", "marketing", "logistics", "energy", "engineering", "health", "research", "public"] as const;
export type Sector = (typeof SECTORS)[number];

/** Systems with a documented feed. Employers' own sites and the search index are read in their own way. */
export type FeedAdapter = Exclude<SourceAdapter, "careers" | "search">;

export type Board = {
  adapter: FeedAdapter;
  /** The employer's own address on that system. */
  board: string;
  company: string;
  sector: Sector | null;
  /** YYYY-MM-DD of the day this address was last tested by hand and answered. */
  verifiedOn: string;
  /** Ask only for these countries. For groups whose full list is thousands of roles long. */
  only?: Market[];
  /**
   * The exact entry in the UK register of licensed sponsors that is this employer, looked up by a person.
   * Company names are too alike to be matched by a program: "Stripe Consulting Limited" is not Stripe.
   */
  ukRegisterName?: string;
};

/** An employer's own site, read through the sitemap it publishes for crawlers. */
export type CareerSite = {
  adapter: "careers";
  /** A short name of its own. It must not change, because vacancies are stored under it. */
  board: string;
  company: string;
  sector: Sector | null;
  platform: Extract<Platform, "company" | "workday">;
  /** Sitemaps, or lists of sitemaps. */
  sitemaps: string[];
  /** Which sitemaps of a list to read. All of them when left out. */
  lists?: RegExp;
  /** Which addresses are vacancies. */
  pages: RegExp;
  /** The country of every vacancy on it, for a national firm whose pages do not say. */
  country?: Market;
  /** The site serves several known brands of one group, so the name on each page is shown and not the group's. */
  brands?: boolean;
  /** YYYY-MM-DD of the day it was last read from end to end by hand. */
  verifiedOn: string;
  /** See `Board`. */
  ukRegisterName?: string;
};

export type FeedPlace = { text: string; /** Name or ISO code, when the feed has a field for it. */ country: string | null };

/** One vacancy as the feed gives it, in one shape for every system. Null means the feed did not say. */
export type FeedPosting = {
  externalId: string;
  title: string;
  /** Only when the feed serves several employers. */
  company: string | null;
  places: FeedPlace[];
  employmentType: string | null;
  department: string | null;
  url: string;
  /** Plain text. Null when it takes another request, which is made only for relevant vacancies. */
  description: string | null;
  postedOn: string | null;
};

export type FeedResult =
  | {
      ok: true;
      postings: FeedPosting[];
      /**
       * How much a missing vacancy means. "all": the feed lists everything, so it is closed. A date: only vacancies
       * posted after it are sure to be listed. Null: nothing can be concluded.
       */
      covers: "all" | string | null;
    }
  | { ok: false; problem: string };

/** Kept beside the requirements of a vacancy, because both come from reading its text. */
export type StoredRequirements = JobRequirements & {
  /** YYYY-MM-DD of the day the text itself was fetched, which can be earlier than the last look at the list. */
  readOn?: string;
  /** The main language of the text. Null when it could not be told. */
  writtenIn?: string | null;
  /** Fingerprint of the text, to tell one role in several cities from several roles with one title. */
  textKey?: string | null;
};
