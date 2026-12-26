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
};

it("keeps unanswered questions empty instead of guessing", () => {
  expect(preferencesSchema.parse(base)).toMatchObject({ graduationMonth: null, targetRoles: [], workAuthorizations: [] });
});

it("rejects impossible months and unknown time zones", () => {
  expect(preferencesSchema.safeParse({ ...base, graduationMonth: "2027-13" }).success).toBe(false);
  expect(preferencesSchema.safeParse({ ...base, timeZone: "Mars/Base" }).success).toBe(false);
});

it("needs a name for a fact", () => {
  expect(factSchema.safeParse({ kind: "skill", title: "  ", organization: "", startDate: "", endDate: "", detail: "" }).success).toBe(false);
});
