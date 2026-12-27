import { describe, expect, it } from "vitest";
import { interestsOf, KINDS, kindOf, planDay, targetOf, weekOfQueries, widerQueries } from "@/lib/discovery/plan";

const day = (n: number) => new Date(Date.UTC(2026, 11, 31 + n, 20));

describe("the plan of searches", () => {
  it("covers every kind of work, country and platform in about a week", () => {
    const start = 0;
    const all = new Set(Array.from({ length: 7 }, (_, i) => planDay(day(start + i), 15)).flat().map((q) => `${q.target} ${q.kind} ${q.country}`));
    const wanted = new Set(weekOfQueries(Math.floor(day(start).getTime() / 86_400_000 / 7), 2027).map((q) => `${q.target} ${q.kind} ${q.country}`));
    const missed = [...wanted].filter((w) => !all.has(w));
    // The list itself changes on one of the seven days, because some countries take turns by the week.
    expect(missed.length).toBeLessThanOrEqual(wanted.size * 0.1);
    for (const kind of KINDS) expect([...all].some((a) => a.includes(kind))).toBe(true);
    for (const target of ["linkedin", "indeed", "glassdoor", "glints", "jobstreet", "company"]) expect([...all].some((a) => a.startsWith(target)), target).toBe(true);
  });
  it("never goes over the limit or asks the same twice in a day", () => {
    const interests = interestsOf([{ targetRoles: ["Strategy consultant"], targetCountries: ["SG", "ID"] }]);
    for (const limit of [0, 1, 2, 15, 200]) {
      const plan = planDay(day(0), limit, interests);
      expect(plan.length).toBeLessThanOrEqual(limit);
      expect(new Set(plan.map((q) => q.query)).size).toBe(plan.length);
    }
  });
  it("leans towards what people look for, without leaving out the rest", () => {
    const interests = interestsOf([{ targetRoles: ["Management Consultant"], targetCountries: ["MY"] }]);
    const plan = planDay(day(0), 15, interests);
    expect(plan.filter((q) => q.country === "MY" && q.kind === "management consulting").length).toBeGreaterThanOrEqual(2);
    expect(plan.filter((q) => q.country !== "MY").length).toBeGreaterThanOrEqual(9);
  });
  it("uses Indonesian words on Indonesian boards", () => {
    expect(weekOfQueries(0, 2027).find((q) => q.target === "glints" && q.kind === "graduate programmes")!.query).toMatch(/management trainee|lulusan baru/);
  });
  it("sends counts of people and never their words", () => {
    const interests = interestsOf([{ targetRoles: ["Strategy consultant for my friend Budi"], targetCountries: ["SG"] }]);
    expect(JSON.stringify(interests)).not.toContain("Budi");
    expect(planDay(day(0), 20, interests).some((q) => /budi/i.test(q.query))).toBe(false);
  });
  it.each([["Strategy Consultant", "strategy consulting"], ["Consultant", "management consulting"], ["Management Trainee", "graduate programmes"], ["Pricing Analyst", "commercial strategy"], ["Business Analyst", "business analyst"], ["Corporate Strategy Associate", "corporate strategy"], ["Florist", null]])("reads %s as %s", (role, kind) => expect(kindOf(role)).toBe(kind));
});

describe("one person's own search", () => {
  it("keeps their words and takes out search operators", () => {
    const queries = widerQueries({ role: 'pricing analyst site:evil.example -jobs "x"', country: "SG" }, day(0));
    expect(queries.map((q) => q.target)).toEqual(["linkedin", "jobstreet", "company"]);
    expect(queries[0]!.query).toBe("site:sg.linkedin.com/jobs/view pricing analyst site evil.example jobs x Singapore");
  });
  it("knows which platform a logged search was about", () => {
    expect(widerQueries({ role: "analyst", country: "GB" }, day(0)).map((q) => targetOf(q.query))).toEqual(["linkedin", "company"]);
    expect(targetOf("site:linkedin.com/jobs/view graduate")).toBe("linkedin");
    expect(targetOf("person:abc")).toBeNull();
  });
});
