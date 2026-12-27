import type { RecommendationFilters, RecommendationGroup, RecommendationPage, SourceAdapter } from "@/lib/domain/discovery";
import { NO_FILTERS } from "@/lib/domain/discovery";
import { MARKETS } from "@/lib/domain/mobility";

/** In the order of the list. */
export const GROUPS: Record<RecommendationGroup, { label: string; meaning: string }> = {
  sponsored: { label: "Sponsorship stated", meaning: "The vacancy says sponsorship is available. Read its exact words before you rely on it." },
  open_to_you: { label: "Open to you", meaning: "You declared that you may already work in these countries." },
  unverified: { label: "Not verified", meaning: "Nothing settles whether you could be hired from abroad. Ask the employer before you spend much time." },
  excluded: { label: "Not open to you", meaning: "The vacancy rules you out as it is written, for the reason shown on each one." },
};
export const GROUP_KEYS = Object.keys(GROUPS) as RecommendationGroup[];
export const RECENCY = [7, 14, 30, 60];
export const ADAPTER_NAMES: Record<SourceAdapter, string> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters", arbeitnow: "Arbeitnow", careers: "its own website", search: "a search index" };

/** No country chosen means the person's own target countries, unless they asked for all of them. */
export type DiscoverFilters = RecommendationFilters & { everywhere: boolean };

type Params = Record<string, string | string[] | undefined>;

export function readDiscoverFilters(params: Params): DiscoverFilters {
  const all = (key: string) => [params[key]].flat().filter((v) => v !== undefined);
  const one = (key: string) => all(key)[0] ?? "";
  const countries = all("country").map((c) => c.toUpperCase());
  return {
    ...NO_FILTERS,
    everywhere: countries.includes("ALL"),
    countries: [...new Set(countries)].filter((c) => Object.hasOwn(MARKETS, c)),
    group: GROUP_KEYS.find((g) => g === one("group")) ?? "all",
    q: one("q").replaceAll("\0", "").trim().slice(0, 100),
    days: RECENCY.find((d) => String(d) === one("days")) ?? null,
    page: /^[1-9]\d{0,3}$/.test(one("page")) ? Number(one("page")) : 1,
  };
}

/** Any change other than the page itself goes back to page 1. */
export function discoverHref(filters: DiscoverFilters, change: Partial<DiscoverFilters> = {}): string {
  const { everywhere, countries, group, q, days, page } = { ...filters, page: Object.keys(change).length ? 1 : filters.page, ...change };
  const params = new URLSearchParams();
  if (everywhere && !countries.length) params.set("country", "all");
  for (const country of countries) params.append("country", country);
  if (group !== "all") params.set("group", group);
  if (q) params.set("q", q);
  if (days) params.set("days", String(days));
  if (page > 1) params.set("page", String(page));
  return params.size ? `/jobs/discover?${params}` : "/jobs/discover";
}

export const isFiltered = ({ countries, group, q, days }: RecommendationFilters) => countries.length > 0 || group !== "all" || q !== "" || days !== null;

type Reading = { ok: boolean; checkedAt: Date | null };
/** Every source that was tried failed. One that was not tried yet says nothing. */
export function noneAnswered(sources: Reading[]) {
  const read = sources.filter((s) => s.checkedAt);
  return read.length > 0 && read.every((s) => !s.ok);
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** One sentence for the whole result, whatever page or group is on screen. */
export function discoverTitle({ counts, refreshedAt, sources }: Pick<RecommendationPage, "counts" | "refreshedAt"> & { sources: Reading[] }, filters: RecommendationFilters, ownCountries: boolean): string {
  const { open_to_you: open, sponsored, unverified, excluded } = counts;
  const total = open + sponsored + unverified;
  // Words up to ten, and figures for all of them as soon as one is larger.
  const n = (value: number) => (Math.max(total, excluded) > 10 ? String(value) : WORDS[value]!);
  const narrowed = Boolean(filters.q || filters.countries.length);
  if (!total) {
    if (excluded) return excluded === 1 ? "One role was found, and it is not open to you as stated" : `${capital(n(excluded))} roles were found, and none is open to you as stated`;
    if (!refreshedAt) return "No vacancies have been read yet";
    if (noneAnswered(sources)) return "The sources could not be read, so there is nothing to show yet";
    return narrowed || filters.days ? "No open role matches your filters" : ownCountries ? "No open role in your target countries right now" : "No open role was found";
  }
  const roles = total === 1 ? "role" : "roles";
  const when = filters.days ? ` from the last ${filters.days} days` : "";
  const what = narrowed
    ? `${capital(n(total))} ${roles}${when} ${total === 1 ? "matches" : "match"} your filters`
    : `${capital(n(total))} open ${roles}${when} ${ownCountries ? "in your target countries" : "found"}`;
  if (total === 1) return `${what}, ${sponsored ? "and it states sponsorship" : open ? "where you may already work" : "without proven sponsorship"}`;
  if (sponsored) return `${what}, and ${sponsored === total ? "all" : n(sponsored)} ${sponsored === 1 ? "states" : "state"} sponsorship`;
  if (open === total) return `${what}, all where you may already work`;
  if (open) return `${what}, and ${n(open)} ${open === 1 ? "is" : "are"} where you may already work`;
  return `${what}, none with proven sponsorship`;
}

export function pageRange({ page, shown, total, size }: { page: number; shown: number; total: number; size: number }) {
  const from = shown ? (page - 1) * size + 1 : 0;
  return { from, to: shown ? from + shown - 1 : 0, pages: Math.max(1, Math.ceil(total / size)) };
}

/** Addresses come from feeds. Only an ordinary web page becomes a link. */
export function webLink(address: string): string | null {
  const url = URL.canParse(address) ? new URL(address) : null;
  return url && /^https?:$/.test(url.protocol) ? url.href : null;
}
