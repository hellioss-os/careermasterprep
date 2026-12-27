import { expect, it } from "vitest";
import { discoverHref, discoverTitle, isFiltered, pageRange, readDiscoverFilters, webLink, type DiscoverFilters } from "@/app/(app)/jobs/discover/view";
import { NO_FILTERS } from "@/lib/domain/discovery";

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

