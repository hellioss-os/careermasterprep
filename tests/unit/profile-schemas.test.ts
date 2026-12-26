import { expect, it } from "vitest";
import { factSchema, preferencesSchema, splitList } from "@/lib/profile/schemas";

it("splits lists, trims them and drops blanks and repeats", () => {
  expect(splitList(" Analyst ,, strategy  intern\nanalyst; ")).toEqual(["Analyst", "strategy intern"]);
});

const base = {
  fullName: "",
  headline: "",
  targetRoles: "",
  targetLocations: "",
  targetIndustries: "",
  graduationMonth: "",
  languages: [],
  workAuthorizations: [],
  salaryPreference: "",
  timeZone: "Asia/Jakarta",
  nationality: "",
  targetCountries: [],
  experienceYears: "",
};

it("keeps unanswered questions empty instead of guessing", () => {
  expect(preferencesSchema.parse(base)).toMatchObject({ graduationMonth: null, targetRoles: [], workAuthorizations: [], nationality: null, targetCountries: [], experienceYears: null });
});

it("rejects impossible months and unknown time zones", () => {
  expect(preferencesSchema.safeParse({ ...base, graduationMonth: "2027-13" }).success).toBe(false);
  expect(preferencesSchema.safeParse({ ...base, timeZone: "Mars/Base" }).success).toBe(false);
});

it("needs a name for a fact", () => {
  expect(factSchema.safeParse({ kind: "skill", title: "  ", organization: "", startDate: "", endDate: "", detail: "" }).success).toBe(false);
});

it("takes 0 years as an answer, and refuses parts of years and impossible numbers", () => {
  expect(preferencesSchema.parse({ ...base, experienceYears: "0" }).experienceYears).toBe(0);
  for (const experienceYears of ["1.5", "-1", "70", "two"]) expect(preferencesSchema.safeParse({ ...base, experienceYears }).success).toBe(false);
});

it("only takes countries it knows, and drops repeats", () => {
  expect(preferencesSchema.parse({ ...base, nationality: "ID", targetCountries: ["SG", "GB", "SG"] })).toMatchObject({ nationality: "ID", targetCountries: ["SG", "GB"] });
  expect(preferencesSchema.safeParse({ ...base, nationality: "ZZ" }).success).toBe(false);
  expect(preferencesSchema.safeParse({ ...base, targetCountries: ["XX"] }).success).toBe(false);
});
