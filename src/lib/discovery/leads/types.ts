import type { SearchOnlyPlatform } from "@/lib/domain/discovery";

/** What a search index says about one page, before anything is made of it. */
export type Found = { url: string; title: string; excerpt: string };

/** One vacancy on a job board, known only from a search index. */
export type Lead = {
  platform: SearchOnlyPlatform;
  /** The board's own number for the vacancy. */
  externalId: string;
  /** Without tracking. */
  url: string;
  title: string;
  company: string;
  location: string | null;
  /** ISO codes. */
  countries: string[];
  employmentType: string | null;
  /** The level the board gives, for example "Mid-Senior level". */
  level: string | null;
  excerpt: string;
};
export type Drop =
  /** A list, a company page, advice. */
  | "not_a_vacancy"
  /** One vacancy, but the index shows no title for it. */
  | "no_title"
  | "no_employer"
  | "no_place"
  /** By its number or the year in its title it is from long ago. */
  | "old"
  /** Other work, too senior, or a country the app does not cover. */
  | "not_relevant";
export type Reading =
  | { kind: "lead"; lead: Lead }
  /** The index itself says it has closed. */
  | { kind: "closed"; platform: SearchOnlyPlatform; externalId: string }
  | { kind: "dropped"; platform: SearchOnlyPlatform; reason: Drop }
  /** Not on one of these boards. */
  | { kind: "elsewhere"; url: string };

/** What the reader of one board returns. Null stands for "the index does not say". */
export type Draft = Omit<Lead, "platform" | "excerpt" | "title" | "company"> & { title: string | null; company: string | null; closed?: boolean; old?: boolean };
export type BoardReader = (url: URL, title: string, excerpt: string) => Draft | null;
