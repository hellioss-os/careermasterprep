import { afterEach, expect, it, vi } from "vitest";

const cookie = { value: undefined as string | undefined };
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (cookie.value ? { value: cookie.value } : undefined) }) }));
import * as fixture from "@/app/(app)/jobs/discover/fixture";
import type { CurrentUser } from "@/lib/auth/user";

const user = { id: "u" } as CurrentUser;
const filters = { countries: [], group: "all" as const, q: "", days: null, page: 1 };
afterEach(() => vi.unstubAllEnvs());

it("holds nothing and refuses every action in production, whatever the cookie says", async () => {
  vi.stubEnv("NODE_ENV", "production");
  cookie.value = "60";
  expect(await fixture.listRecommendations(user, filters)).toMatchObject({ items: [], total: 0, refreshedAt: null, sources: [] });
  const id = crypto.randomUUID();
  await expect(fixture.savePosting("u", id)).rejects.toThrow("not available");
  await expect(fixture.dismissPosting("u", id)).rejects.toThrow("not available");
  await expect(fixture.undoDismissPosting("u", id)).rejects.toThrow("not available");
  await expect(fixture.requestRefresh()).rejects.toThrow("not available");
  expect(await fixture.prepareSelection({ postingIds: [id], jobIds: [], template: "standard", withCoverLetter: false })).toMatchObject({ ok: false });
});

it("marks every made-up employer and only links to example.com", async () => {
  cookie.value = "partial";
  const { items, sources } = await fixture.listRecommendations(user, filters);
  expect(items).toHaveLength(12);
  for (const { posting, sponsorship } of items) {
    expect(posting.company).toContain("(made up)");
    for (const url of [posting.url, ...sponsorship.evidence.map((e) => e.sourceUrl)]) expect(new URL(url).hostname).toBe("example.com");
  }
  expect(sources.every((s) => s.company.includes("(made up)"))).toBe(true);
});
