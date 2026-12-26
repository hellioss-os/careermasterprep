import { expect, it } from "vitest";
import { countryOptions } from "@/lib/profile/countries";
import { missingForDiscovery, suggestForIndonesia, type Suggestible } from "@/lib/profile/suggestions";

const empty: Suggestible = { nationality: "", targetRoles: "", targetCountries: [], experienceYears: "", languages: [], workAuthorizations: [] };

it("fills an empty form with answers that agree with each other", () => {
  const filled = suggestForIndonesia(empty);
  expect(filled).toMatchObject({ nationality: "ID", experienceYears: "0", languages: [{ name: "Bahasa Indonesia", level: "native" }] });
  expect(filled.targetCountries).toContain("ID");
  expect(filled.workAuthorizations).toContainEqual({ country: "Indonesia", status: "citizen_or_pr" });
  // One row for every country chosen, and sponsorship only for the foreign ones.
  expect(filled.workAuthorizations).toHaveLength(filled.targetCountries.length);
  expect(filled.workAuthorizations.filter((w) => w.status === "needs_sponsorship").map((w) => w.country)).not.toContain("Indonesia");
  for (const family of [/consult/i, /strategy/i, /business analy/i, /operations/i, /commercial/i, /finance/i]) expect(filled.targetRoles).toMatch(family);
});

it("keeps every answer the person already gave", () => {
  const filled = suggestForIndonesia({
    nationality: "MY",
    targetRoles: "Data analyst",
    targetCountries: ["DE"],
    experienceYears: "2",
    languages: [{ name: "bahasa indonesia", level: "fluent" }],
    workAuthorizations: [{ country: "Germany", status: "permit_held" }],
  });
  expect(filled).toMatchObject({ nationality: "MY", targetRoles: "Data analyst", targetCountries: ["DE"], experienceYears: "2", languages: [{ name: "bahasa indonesia", level: "fluent" }] });
  expect(filled.workAuthorizations).toEqual([
    { country: "Germany", status: "permit_held" },
    { country: "Indonesia", status: "citizen_or_pr" },
  ]);
});

it("does not suggest more rows than the form can save", () => {
  const targetCountries = ["SG", "MY", "GB", "IE", "DE", "NL", "FR", "ES", "IT", "BE", "SE", "DK"] as const;
  expect(suggestForIndonesia({ ...empty, targetCountries: [...targetCountries] }).workAuthorizations).toHaveLength(10);
});

const complete = { targetRoles: ["Analyst"], targetCountries: ["ID"], nationality: "ID", experienceYears: 0, workAuthorizations: [{ country: "Indonesia", status: "citizen_or_pr" as const }], languages: [{ name: "English", level: "fluent" as const }] };

it("names the answers the list of vacancies still needs", () => {
  expect(missingForDiscovery(complete)).toEqual([]);
  expect(missingForDiscovery({ ...complete, targetRoles: [], experienceYears: null })).toEqual(["roles", "years of experience"]);
  expect(missingForDiscovery({ targetRoles: [], targetCountries: [], nationality: null, experienceYears: null, workAuthorizations: [], languages: [] })).toHaveLength(6);
  expect(missingForDiscovery({ ...complete, languages: [{ name: "Bahasa Indonesia", level: "native" }] })).toEqual(["level of English"]);
});

it("lists countries by name for the nationality question", () => {
  const options = countryOptions();
  expect(options.length).toBeGreaterThan(190);
  expect(options).toContainEqual({ code: "ID", name: "Indonesia" });
  expect(options.every((o) => o.name !== o.code)).toBe(true);
});
