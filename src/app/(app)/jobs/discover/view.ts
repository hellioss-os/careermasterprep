import { relativeDay, todayIn } from "@/lib/dates";
import {
  PLATFORM_LABELS, PLATFORMS, SORT_ORDERS, type Platform, type PlatformState, type PlatformStatus, type Recommendation, type RecommendationFilters, type RecommendationGroup, type RecommendationPage, type SourceAdapter,
} from "@/lib/domain/discovery";
import { MARKETS, SPONSORSHIP_CLASS_LABELS, SPONSORSHIP_CLASSES, type Market } from "@/lib/domain/mobility";
import { plural } from "@/lib/utils";
import type { ExcerptFrom } from "@/lib/jobs/excerpt";

/** In the order of the list. */
export const GROUPS: Record<RecommendationGroup, { label: string; meaning: string }> = {
  sponsored: { label: "Confirmed sponsorship", meaning: "The vacancy says sponsorship is available. Read its exact words before you rely on it." },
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
const LONGEST = 100;

export function readDiscoverFilters(params: Params): DiscoverFilters {
  const all = (key: string) => [params[key]].flat().filter((v) => v !== undefined);
  const one = (key: string) => all(key)[0] ?? "";
  const words = (key: string) => one(key).replaceAll("\0", "").trim().slice(0, LONGEST);
  const countries = all("country").flatMap((c) => c.toUpperCase().split(","));
  return {
    everywhere: countries.includes("ALL"),
    countries: [...new Set(countries)].filter((c) => Object.hasOwn(MARKETS, c)),
    group: GROUP_KEYS.find((g) => g === one("group")) ?? "all",
    q: words("q"),
    company: words("company"),
    place: words("place"),
    platforms: PLATFORMS.filter((p) => all("source").includes(p)),
    sponsorship: SPONSORSHIP_CLASSES.filter((c) => all("sponsorship").includes(c)),
    graduation: one("graduation") === "fits" ? "fits" : "any",
    days: RECENCY.find((d) => String(d) === one("days")) ?? null,
    sort: SORT_ORDERS.find((o) => o === one("sort")) ?? "fit",
    page: /^[1-9]\d{0,3}$/.test(one("page")) ? Number(one("page")) : 1,
  };
}

/** Any change other than the page itself goes back to page 1. */
export function discoverHref(filters: DiscoverFilters, change: Partial<DiscoverFilters> = {}): string {
  const f = { ...filters, page: Object.keys(change).length ? 1 : filters.page, ...change };
  const params = new URLSearchParams();
  for (const key of ["q", "company", "place"] as const) if (f[key]) params.set(key, f[key]);
  if (f.everywhere && !f.countries.length) params.set("country", "all");
  for (const country of f.countries) params.append("country", country);
  for (const platform of f.platforms) params.append("source", platform);
  for (const kind of f.sponsorship) params.append("sponsorship", kind);
  if (f.graduation !== "any") params.set("graduation", f.graduation);
  if (f.days) params.set("days", String(f.days));
  if (f.group !== "all") params.set("group", f.group);
  if (f.sort !== "fit") params.set("sort", f.sort);
  if (f.page > 1) params.set("page", String(f.page));
  return params.size ? `/jobs/discover?${params}` : "/jobs/discover";
}

export type Chip = { label: string; href: string; /** What taking it away changes. */ change: Partial<DiscoverFilters> };
/** One for each choice the person made, with the address that takes only that one away. */
export function activeFilters(filters: DiscoverFilters): Chip[] {
  const chips: Chip[] = [];
  const add = (label: string, change: Partial<DiscoverFilters>) => chips.push({ label, href: discoverHref(filters, change), change });
  const without = <T,>(list: T[], gone: T) => list.filter((v) => v !== gone);
  if (filters.q) add(`Role: ${filters.q}`, { q: "" });
  if (filters.company) add(`Company: ${filters.company}`, { company: "" });
  if (filters.place) add(`Place: ${filters.place}`, { place: "" });
  if (filters.everywhere && !filters.countries.length) add("Any country", { everywhere: false });
  for (const c of filters.countries) add(MARKETS[c as Market], { countries: without(filters.countries, c) });
  for (const p of filters.platforms) add(PLATFORM_LABELS[p], { platforms: without(filters.platforms, p) });
  for (const c of filters.sponsorship) add(c === "unknown" ? "Sponsorship unknown" : SPONSORSHIP_CLASS_LABELS[c], { sponsorship: without(filters.sponsorship, c) });
  if (filters.graduation === "fits") add("Fits my graduation date", { graduation: "any" });
  if (filters.days) add(`Last ${filters.days} days`, { days: null });
  if (filters.group !== "all") add(`Group: ${GROUPS[filters.group].label}`, { group: "all" });
  return chips;
}
/** The choices made behind the Filters button. The three search fields are always in view, so they do not count. */
export const inSheet = (filters: DiscoverFilters) => activeFilters({ ...filters, q: "", company: "", place: "" }).length;

/** Looking everywhere widens the list, so it is a choice but not a filter. */
export const isFiltered = (filters: DiscoverFilters) => activeFilters({ ...filters, everywhere: false }).length > 0;

const day = (at: Date, today: string, timeZone: string) => relativeDay(todayIn(timeZone, at), today);

type Posting = Recommendation["posting"];
export const checkedLine = (posting: Pick<Posting, "verification" | "verifiedAt" | "lastSeenAt">, today: string, timeZone: string) =>
  posting.verification === "verified" ? `Checked on the employer’s site, ${day(posting.verifiedAt ?? posting.lastSeenAt, today, timeZone)}` : "Found through search, not checked with the employer";

const siteName = (platform: Platform) => (platform === "company" ? "the employer’s site" : PLATFORM_LABELS[platform]);

/** The way to the vacancy: the employer's own page when it is known, otherwise the place that names it. */
export function postingAction({ applyUrl, url, platform }: Pick<Posting, "applyUrl" | "url" | "platform">): { label: string; href: string } | null {
  const own = applyUrl ? webLink(applyUrl) : null;
  if (own) return { label: "Apply on the employer’s site", href: own };
  const href = webLink(url);
  return href ? { label: `Open on ${siteName(platform)}`, href } : null;
}

export type Place = { platform: Platform; href: string | null };
/** Every platform once, the leading record first. */
export function publishedOn(posting: Pick<Posting, "platform" | "url">, others: { platform: Platform; url: string }[]): Place[] {
  const seen = new Map<Platform, Place>();
  for (const { platform, url } of [posting, ...others]) if (!seen.has(platform)) seen.set(platform, { platform, href: webLink(url) });
  return [...seen.values()];
}

export const STATES: Record<PlatformState, { label: string; tone: "success" | "info" | "warning" | "neutral" }> = {
  working: { label: "Working", tone: "success" },
  partial: { label: "Works in part", tone: "info" },
  needs_setup: { label: "Needs setup", tone: "neutral" },
  failing: { label: "Failing", tone: "warning" },
  not_read_yet: { label: "Not read yet", tone: "neutral" },
};

/** One line for all platforms. The short one, for phones, names only what works and what fails. */
export function platformLine(platforms: Pick<PlatformStatus, "state">[], short = false): string {
  if (!platforms.length) return "No source has reported yet";
  const n = (state: PlatformState) => platforms.filter((p) => p.state === state).length;
  const setup = n("needs_setup");
  return [
    `${n("working")} of ${plural(platforms.length, "source")} working`,
    !short && n("partial") && `${n("partial")} in part`,
    n("failing") && `${n("failing")} failing`,
    !short && setup && `${setup} ${setup === 1 ? "needs" : "need"} setup`,
    !short && n("not_read_yet") && `${n("not_read_yet")} not read yet`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** Until the platforms have reported, the employers do. */
export function sourcesLine(platforms: Pick<PlatformStatus, "state">[], sources: Reading[], short = false): string {
  if (platforms.length) return platformLine(platforms, short);
  const read = sources.filter((s) => s.checkedAt);
  return read.length ? `${read.filter((s) => s.ok).length} of ${plural(read.length, "employer")} could be read` : "No source has been read yet";
}

/** Names an excerpt's own site, so the person knows where to copy the text from. */
export const excerptFrom = ({ platform, url }: Pick<Posting, "platform" | "url">): ExcerptFrom => ({ site: siteName(platform), href: webLink(url) });

type Reading = { ok: boolean; checkedAt: Date | null };
/** Every source that was tried failed. One that was not tried yet says nothing. */
export function noneAnswered(sources: Reading[]) {
  const read = sources.filter((s) => s.checkedAt);
  return read.length > 0 && read.every((s) => !s.ok);
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** One sentence for the whole result, whatever page or group is on screen. */
export function discoverTitle({ counts, refreshedAt, sources }: Pick<RecommendationPage, "counts" | "refreshedAt"> & { sources: Reading[] }, filters: DiscoverFilters, ownCountries: boolean): string {
  const { open_to_you: open, sponsored, unverified, excluded } = counts;
  const total = open + sponsored + unverified;
  // Words up to ten, and figures for all of them as soon as one is larger.
  const n = (value: number) => (Math.max(total, excluded) > 10 ? String(value) : WORDS[value]!);
  const narrowed = isFiltered({ ...filters, days: null, group: "all" });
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
