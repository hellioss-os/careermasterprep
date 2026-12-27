import "server-only";
import { parseSitemap, unpackSitemap, type SitemapEntry } from "@/lib/discovery/sitemap";
import type { CareerSite } from "@/lib/discovery/types";
import { SourceProblem, type Reader } from "../http";
import { openAllowed, siteOf } from "../robots";

const MAX_FILES = 40;
/** Some Workday sites stop at a hundred vacancies, a few fewer when some are hidden. A list of that length may be cut short. */
const WORKDAY_CUT = { from: 90, to: 100 };

export type Listing = {
  entries: SitemapEntry[];
  /** True only when every file was read to its end, so that a page that is missing has really left. */
  complete: boolean;
  /** What went wrong with a part of it, when the rest could be read. */
  problem: string | null;
};

/** Every address a site lists, from its sitemaps and the ones those point to. Throws when none could be read. */
export async function readListing(site: Pick<CareerSite, "sitemaps" | "lists" | "platform">, reader: Reader): Promise<Listing> {
  const listing: Listing = { entries: [], complete: true, problem: null };
  const queue = site.sitemaps.map((url) => ({ url, depth: 0 }));
  // A list may only name pages of the site it belongs to. Anything else could send the app, or a person, anywhere.
  const own = new Set(site.sitemaps.map(siteOf));
  const isOwn = (url: string) => URL.canParse(url) && own.has(siteOf(url));
  const seen = new Set(queue.map((q) => q.url));
  let read = 0;
  for (let i = 0; i < queue.length; i++) {
    const { url, depth } = queue[i]!;
    try {
      if (i >= MAX_FILES) throw new SourceProblem("The site has more sitemaps than are read.");
      const { bytes } = await openAllowed(url, reader);
      const xml = unpackSitemap(bytes);
      const map = xml === null ? null : parseSitemap(xml);
      if (!map) throw new SourceProblem("The site's list of vacancies was not in the expected form.");
      read++;
      if (!map.complete) listing.complete = false;
      if (map.kind === "index") {
        for (const entry of map.entries) {
          if (seen.has(entry.url) || !isOwn(entry.url) || (site.lists && !site.lists.test(entry.url))) continue;
          seen.add(entry.url);
          if (depth < 2) queue.push({ url: entry.url, depth: depth + 1 });
          else listing.complete = false;
        }
        continue;
      }
      if (site.platform === "workday" && map.entries.length >= WORKDAY_CUT.from && map.entries.length <= WORKDAY_CUT.to) listing.complete = false;
      for (const entry of map.entries) if (isOwn(entry.url)) listing.entries.push(entry);
    } catch (error) {
      // Asked to slow down before anything was read: asking for its other files would only ask for more.
      if (!(error instanceof SourceProblem) || (error.status === 429 && !read)) throw error;
      listing.complete = false;
      listing.problem ??= error.message;
    }
  }
  if (!read) throw new SourceProblem(listing.problem ?? "The site has no list of vacancies.");
  return listing;
}
