import { expect, it } from "vitest";
import { activeFilters, checkedLine, discoverHref, discoverTitle, excerptFrom, inSheet, isFiltered, pageRange, platformLine, postingAction, publishedOn, readDiscoverFilters, sourcesLine, webLink, type DiscoverFilters } from "@/app/(app)/jobs/discover/view";
import { NO_FILTERS, PLATFORMS, type PlatformState } from "@/lib/domain/discovery";
import { platformStatuses, recommendation } from "../fixtures/discover";

const none: DiscoverFilters = { ...NO_FILTERS, everywhere: false };

it("reads filters from the address and ignores what makes no sense", () => {
  expect(readDiscoverFilters({})).toEqual(none);
  expect(readDiscoverFilters({ country: ["sg", "GB", "XX", "GB"], group: "sponsored", q: "  analyst\0 ", days: "14", page: "3" })).toEqual({ ...NO_FILTERS, countries: ["SG", "GB"], group: "sponsored", q: "analyst", days: 14, page: 3, everywhere: false });
  expect(readDiscoverFilters({ country: "all" })).toEqual({ ...none, everywhere: true });
  expect(discoverHref({ ...none, everywhere: true }, { days: 7 })).toBe("/jobs/discover?country=all&days=7");
  expect(readDiscoverFilters({ country: "constructor", group: "toString", days: "9999", page: "-2" })).toEqual(none);
  expect(readDiscoverFilters({ page: "1e9", q: "x".repeat(500) })).toMatchObject({ page: 1, q: "x".repeat(100) });
});

it("writes an address that reads back the same, and starts at page 1 when a filter changes", () => {
  const filters: DiscoverFilters = { ...NO_FILTERS, everywhere: false, countries: ["SG", "GB"], group: "unverified", q: "ops & strategy", days: 7, page: 2 };
  const params = new URL(discoverHref(filters), "https://x.test").searchParams;
  expect(readDiscoverFilters({ country: params.getAll("country"), group: params.get("group")!, q: params.get("q")!, days: params.get("days")!, page: params.get("page")! })).toEqual(filters);
  expect(discoverHref(filters, { group: "sponsored" })).not.toContain("page=");
  expect(discoverHref(filters, { page: 3 })).toContain("page=3");
  expect(discoverHref(none)).toBe("/jobs/discover");
  expect(isFiltered(none)).toBe(false);
  expect(isFiltered({ ...none, page: 4 })).toBe(false);
  expect(isFiltered({ ...none, days: 7 })).toBe(true);
});

const counts = (open_to_you: number, sponsored: number, unverified: number, excluded: number) => ({ open_to_you, sponsored, unverified, excluded });
const read = (ok: boolean) => ({ ok, checkedAt: new Date() as Date | null });
const title = (c: ReturnType<typeof counts>, filters: Partial<DiscoverFilters> = {}, hasGoals = true, refreshedAt: Date | null = new Date(), sources = [read(true)]) => discoverTitle({ counts: c, refreshedAt, sources }, { ...none, ...filters }, hasGoals);

it("says what the list means for this person", () => {
  expect(title(counts(3, 2, 2, 5))).toBe("Seven open roles in your target countries, and two state sponsorship");
  expect(title(counts(0, 1, 0, 0))).toBe("One open role in your target countries, and it states sponsorship");
  expect(title(counts(1, 0, 11, 0))).toBe("12 open roles in your target countries, and 1 is where you may already work");
  expect(title(counts(0, 0, 4, 0))).toBe("Four open roles in your target countries, none with proven sponsorship");
  expect(title(counts(2, 0, 0, 0))).toBe("Two open roles in your target countries, all where you may already work");
});

it("does not claim goals that were never given, or a search the person did not make", () => {
  expect(title(counts(0, 0, 4, 0), {}, false)).toBe("Four open roles found, none with proven sponsorship");
  expect(title(counts(0, 0, 4, 0), { days: 7 })).toBe("Four open roles from the last 7 days in your target countries, none with proven sponsorship");
  expect(title(counts(0, 0, 4, 0), { q: "ops" })).toBe("Four roles match your filters, none with proven sponsorship");
});

it("is plain about an empty list", () => {
  expect(title(counts(0, 0, 0, 0), {}, true, null)).toBe("No vacancies have been read yet");
  expect(title(counts(0, 0, 0, 0))).toBe("No open role in your target countries right now");
  expect(title(counts(0, 0, 0, 0), { countries: ["SG"] })).toBe("No open role matches your filters");
  expect(title(counts(0, 0, 0, 0), {}, true, new Date(), [read(false), read(false), { ok: false, checkedAt: null }])).toBe("The sources could not be read, so there is nothing to show yet");
  expect(title(counts(0, 0, 0, 0), {}, true, new Date(), [read(true), { ok: false, checkedAt: null }])).toBe("No open role in your target countries right now");
  expect(title(counts(0, 0, 0, 1))).toBe("One role was found, and it is not open to you as stated");
  expect(title(counts(0, 0, 0, 6))).toBe("Six roles were found, and none is open to you as stated");
});

it("works out which results are on screen", () => {
  expect(pageRange({ page: 1, shown: 0, total: 0, size: 25 })).toEqual({ from: 0, to: 0, pages: 1 });
  expect(pageRange({ page: 3, shown: 10, total: 60, size: 25 })).toEqual({ from: 51, to: 60, pages: 3 });
  expect(pageRange({ page: 1, shown: 1, total: 1, size: 25 })).toEqual({ from: 1, to: 1, pages: 1 });
});

it("only links to web pages", () => {
  expect(webLink("https://example.com/a")).toBe("https://example.com/a");
  expect(webLink("javascript:alert(1)")).toBeNull();
  expect(webLink("nonsense")).toBeNull();
});

const reread = (href: string) => {
  const { searchParams } = new URL(href, "https://x.test");
  return readDiscoverFilters(Object.fromEntries([...new Set(searchParams.keys())].map((key) => [key, searchParams.getAll(key)])));
};

it("keeps every filter in the address and across pages", () => {
  const filters: DiscoverFilters = {
    ...none, q: "strategy", company: "Müller & Co", place: "Kuala Lumpur", countries: ["SG"], platforms: ["company", "linkedin"], sponsorship: ["confirmed", "unknown"], graduation: "fits", days: 30, sort: "newest", group: "unverified", page: 2,
  };
  expect(reread(discoverHref(filters))).toEqual(filters);
  expect(reread(discoverHref(filters, { page: 3 }))).toEqual({ ...filters, page: 3 });
  expect(readDiscoverFilters({ source: ["myspace", "linkedin", "linkedin"], sponsorship: "maybe", graduation: "yes", sort: "constructor" })).toEqual({ ...none, platforms: ["linkedin"] });
  expect(readDiscoverFilters({ country: "SG,GB" }).countries).toEqual(["SG", "GB"]);
});

it("shows each filter once, and removing one keeps the others", () => {
  const filters: DiscoverFilters = { ...none, q: "analyst", countries: ["SG", "GB"], platforms: ["linkedin"], sponsorship: ["potential"], graduation: "fits", days: 7, sort: "newest" };
  const chips = activeFilters(filters);
  expect(chips.map((c) => c.label)).toEqual(["Role: analyst", "Singapore", "United Kingdom", "LinkedIn", "Potential sponsorship, unverified", "Fits my graduation date", "Last 7 days"]);
  expect(reread(chips[1]!.href)).toEqual({ ...filters, countries: ["GB"] });
  expect(reread(chips[3]!.href)).toEqual({ ...filters, platforms: [] });
  expect(activeFilters(none)).toEqual([]);
  expect(inSheet(filters)).toBe(6);
  expect(excerptFrom(recommendation({ platform: "indeed", url: "https://indeed.example/1" }).posting)).toEqual({ site: "Indeed", href: "https://indeed.example/1" });
  expect(isFiltered({ ...none, company: "Acme" })).toBe(true);
  expect(isFiltered({ ...none, sort: "newest" })).toBe(false);
});

it("says how a vacancy was checked, and never calls a search result checked", () => {
  const now = new Date("2026-12-27T03:00:00Z");
  const verified = recommendation({ verification: "verified", verifiedAt: now }).posting;
  expect(checkedLine(verified, "2026-12-27", "Asia/Jakarta")).toBe("Checked on the employer’s site, today");
  expect(checkedLine({ ...verified, verifiedAt: null, lastSeenAt: new Date("2026-12-24T03:00:00Z") }, "2026-12-27", "Asia/Jakarta")).toBe("Checked on the employer’s site, 3 days ago");
  expect(checkedLine({ ...verified, verification: "unverified" }, "2026-12-27", "Asia/Jakarta")).toBe("Found through search, not checked with the employer");
});

it("prefers the employer’s own page, and names the site otherwise", () => {
  expect(postingAction(recommendation({ applyUrl: "https://employer.example/apply", platform: "linkedin" }).posting)).toEqual({ label: "Apply on the employer’s site", href: "https://employer.example/apply" });
  expect(postingAction(recommendation({ applyUrl: null, platform: "linkedin", url: "https://linkedin.example/1" }).posting)).toEqual({ label: "Open on LinkedIn", href: "https://linkedin.example/1" });
  expect(postingAction(recommendation({ applyUrl: "javascript:alert(1)", platform: "company", url: "https://employer.example/1" }).posting)).toEqual({ label: "Open on the employer’s site", href: "https://employer.example/1" });
  expect(postingAction(recommendation({ applyUrl: null, url: "nonsense" }).posting)).toBeNull();
});

it("names each platform once, the leading one first", () => {
  const item = recommendation({ platform: "workday", url: "https://a.example/1" }, { alsoOn: [
    { platform: "linkedin", url: "https://b.example/1", lastSeenAt: new Date() },
    { platform: "linkedin", url: "https://b.example/2", lastSeenAt: new Date() },
    { platform: "indeed", url: "javascript:1", lastSeenAt: new Date() },
  ] });
  expect(publishedOn(item.posting, item.alsoOn)).toEqual([{ platform: "workday", href: "https://a.example/1" }, { platform: "linkedin", href: "https://b.example/1" }, { platform: "indeed", href: null }]);
});

it("sums the platforms up without hiding what fails", () => {
  const states = (list: PlatformState[]) => platformLine(platformStatuses(list));
  expect(states(PLATFORMS.map((_, i) => (i < 9 ? "working" : "failing")))).toBe("9 of 11 sources working, 2 failing");
  expect(states(["working", "partial", "needs_setup", "needs_setup", "not_read_yet"])).toBe("1 of 5 sources working, 1 in part, 2 need setup, 1 not read yet");
  expect(states(["working"])).toBe("1 of 1 source working");
  expect(platformLine(platformStatuses(["working", "partial", "failing", "needs_setup"]), true)).toBe("1 of 4 sources working, 1 failing");
  expect(sourcesLine([], [read(true), read(false), { ok: false, checkedAt: null }])).toBe("1 of 2 employers could be read");
  expect(sourcesLine([], [])).toBe("No source has been read yet");
  expect(platformLine([])).toBe("No source has reported yet");
});
