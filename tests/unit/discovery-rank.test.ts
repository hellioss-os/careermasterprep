import { describe, expect, it } from "vitest";
import { degreeCountries, rankPosting, type RankedPosting, type Seeker } from "@/lib/discovery/rank";
import { readSponsorship } from "@/lib/discovery/sponsorship";
import { findRequirements, toStored } from "@/lib/jobs/requirements";

const person: Seeker = {
  targetRoles: ["Management Consultant"],
  targetIndustries: [],
  targetLocations: [],
  targetCountries: ["ID", "SG", "GB"],
  nationality: "ID",
  workAuthorizations: [
    { country: "Indonesia", status: "citizen_or_pr" },
    { country: "Singapore", status: "needs_sponsorship" },
    { country: "United Kingdom", status: "needs_sponsorship" },
  ],
  languages: [{ name: "English", level: "fluent" }],
  graduationMonth: "2027-08",
  experienceYears: 0,
  facts: [],
};
const posting = (text: string, more: Partial<RankedPosting> = {}): RankedPosting => {
  const countries = more.countries ?? ["GB"];
  const requirements = toStored(findRequirements(text));
  return { title: "Graduate Consultant", department: null, countries, sector: "consulting", sponsorship: readSponsorship(text, { sourceName: "Test", url: "https://example.com/1", postedOn: null, checkedOn: "2026-12-26", countries }), requirements, skills: requirements.skills.map((s) => s.text), ...more };
};
const rank = (text: string, more: Partial<RankedPosting> = {}, who: Partial<Seeker> = {}) => rankPosting(posting(text, more), { ...person, ...who });
const ukDegree = { kind: "education" as const, title: "BSc Economics", organization: "University of Manchester", detail: "" };

describe("groups", () => {
  it("open to you: declared for every country, not for some", () => {
    expect(rank("Work with clients.", { countries: ["ID"] }).group).toBe("open_to_you");
    expect(rank("Work with clients.", { countries: ["ID", "SG"] }).group).toBe("unverified");
    expect(rank("We cannot sponsor visas.", { countries: ["ID"] }).group).toBe("open_to_you");
  });
  it("sponsored: the vacancy says so, and it is quoted", () => {
    const r = rank("Visa sponsorship is available for this role.");
    expect(r.group).toBe("sponsored");
    expect(r.reasons[0]).toContain("Visa sponsorship is available for this role.");
  });
  it("unverified: silence, and countries they have said nothing about", () => {
    const silent = rank("Work with clients.");
    expect(silent.group).toBe("unverified");
    expect(silent.reasons[0]).toMatch(/does not say/);
    const elsewhere = rank("We cannot sponsor visas.", { countries: ["AU"] });
    expect(elsewhere.group).toBe("unverified");
    expect(elsewhere.reasons.join(" ")).toMatch(/not said whether you may work in Australia/);
    expect(rank("Work with clients.", { countries: [] }).group).toBe("unverified");
  });
  it.each([
    ["no sponsorship", "We cannot sponsor visas for this role.", "We cannot sponsor visas for this role."],
    ["an existing right to work", "You must have the right to work in the UK.", "You must have the right to work in the UK."],
    ["years beyond theirs", "At least 3 years of experience in consulting.", "3 years of experience"],
    ["a graduation window they miss", "Open to students graduating between September 2025 and July 2026.", "graduating between September 2025"],
  ])("excluded for %s, with the words", (_, text, words) => {
    const r = rank(text);
    expect(r.group).toBe("excluded");
    expect(r.reasons[0]).toContain(words);
  });
  it("excluded for citizens only, also on nationality alone, but not for a permanent resident's chance", () => {
    expect(rank("Only Singapore citizens may apply.", { countries: ["SG"] }).group).toBe("excluded");
    expect(rank("Only Singapore citizens may apply.", { countries: ["SG"] }, { workAuthorizations: [] }).group).toBe("excluded");
    expect(rank("Open to Singaporeans and PRs only.", { countries: ["SG"] }, { workAuthorizations: [] }).group).toBe("unverified");
    expect(rank("Khusus Warga Negara Indonesia.", { countries: ["ID"] }).group).toBe("open_to_you");
  });
  it("does not take years of study for years of work", () => {
    expect(rank("At least 2 years of university education, or equivalent work experience.").group).toBe("unverified");
    expect(findRequirements("You have completed three years of undergraduate study and have some work experience.").minYears).toBeNull();
    expect(findRequirements("A degree and 3 years of experience in consulting.").minYears?.years).toBe(3);
  });
  it("lets two years more than theirs through with a note, and stops at more", () => {
    const two = rank("At least 2 years of experience in consulting.");
    expect(two.group).toBe("unverified");
    expect(two.reasons.join(" ")).toMatch(/asks for 2 years of experience and you gave 0.*[Ii]nternships/);
    expect(rank("At least 3 years of experience in consulting.").group).toBe("excluded");
  });
  it("lets anything through when they gave none", () => {
    expect(rank("At least 3 years of experience in consulting.", {}, { experienceYears: null }).group).toBe("unverified");
    expect(rank("At least 3 years of experience in consulting.", {}, { experienceYears: 2 }).group).toBe("unverified");
  });
  it("tells them when the level is unclear", () => {
    expect(rank("Work with clients.", { title: "Consultant" }).reasons.join(" ")).toMatch(/how senior/);
    expect(rank("Work with clients.").reasons.join(" ")).not.toMatch(/how senior/);
  });
});

describe("the graduate route", () => {
  it("needs a degree from that country among the confirmed facts, and only says may", () => {
    const r = rank("Work with clients.", {}, { facts: [ukDegree] });
    expect(r).toMatchObject({ group: "unverified", sponsorship: { status: "graduate_route" } });
    expect(r.reasons[0]).toMatch(/may cover/);
    expect(r.sponsorship.evidence[0]).toMatchObject({ sourceUrl: "https://www.gov.uk/graduate-visa", jurisdiction: "GB" });
    expect(rank("Work with clients.", {}, { facts: [{ ...ukDegree, organization: "Universitas Indonesia, Depok" }] }).sponsorship.status).toBe("unknown");
    expect(rank("Work with clients.", { countries: ["IE"] }, { facts: [ukDegree] }).sponsorship.status).toBe("unknown");
    expect(rank("Work with clients.", { countries: ["SG"] }, { facts: [{ ...ukDegree, organization: "National University of Singapore" }] }).sponsorship.status).toBe("unknown");
  });
  it("matters where a right to work is asked for, not where sponsorship is refused or citizens are asked for", () => {
    expect(rank("You must have the right to work in the UK.", {}, { facts: [ukDegree] }).group).toBe("unverified");
    expect(rank("We cannot sponsor visas.", {}, { facts: [ukDegree] })).toMatchObject({ group: "excluded", sponsorship: { status: "none" } });
    expect(rank("Only UK citizens may apply.", {}, { facts: [ukDegree] }).group).toBe("excluded");
  });
  it("counts degrees only", () => {
    expect(degreeCountries([ukDegree, { ...ukDegree, title: "Exchange semester", organization: "Dublin" }, { kind: "experience", title: "Bachelor party planner", organization: "Berlin", detail: "" }])).toEqual(["GB"]);
  });
});

describe("relevance", () => {
  it("is null without targets, and says why", () => {
    const r = rank("Work with clients.", {}, { targetRoles: [], targetIndustries: [], targetCountries: [], targetLocations: [] });
    expect(r.relevance).toBeNull();
    expect(r.relevanceReasons[0]).toMatch(/Set target roles/);
  });
  it("ranks the same work in a target country above other work elsewhere", () => {
    const near = rank("Work with clients.");
    const far = rank("Work with clients.", { title: "Accounting Assistant", countries: ["FR"] });
    expect(near.relevance!).toBeGreaterThan(far.relevance!);
    expect(far.relevance).toBe(0);
  });
  it("puts roles near the target above roles that only share a broad field", () => {
    const who = { targetRoles: ["Strategy analyst", "Consulting analyst", "Operations analyst", "Commercial analyst"] };
    const score = (title: string, department: string | null = null) => rank("Work with clients.", { title, department }, who).relevance!;
    const order = [score("Strategy Analyst"), score("Strategy Consulting Intern"), score("Sales Executive"), score("Associate", "Sales")];
    expect(order).toEqual([...order].sort((a, b) => b - a));
    expect(new Set(order).size).toBe(4);
    expect(score("Operations Intern")).toBeGreaterThan(score("Operations Specialist"));
  });
  it("drops for a language they have not listed", () => {
    const r = rank("Requirements:\n- Fluent German is required.");
    expect(r.relevance!).toBeLessThan(rank("Work with clients.").relevance!);
    expect(r.relevanceReasons.join(" ")).toContain("German");
  });
  it("reads a language in the title", () => {
    const plain = rank("Work with clients.", { title: "Operations Analyst" });
    for (const title of ["Operations Analyst (Thai Speaker)", "Operations Analyst - Mandarin speaking"]) {
      const r = rank("Work with clients.", { title });
      expect(r.relevance!, title).toBeLessThan(plain.relevance!);
      expect(r.relevanceReasons.join(" ")).toMatch(/asks for (Thai|Mandarin|Chinese)/);
    }
    expect(rank("Work with clients.", { title: "Operations Analyst (English Speaker)" }).relevance).toBe(plain.relevance);
  });
  it("scores a role lower when only an excerpt is known, and says so", () => {
    const full = rank("Work with clients.");
    const excerpt = rank("Work with clients.", { textKind: "snippet" });
    expect(excerpt.relevance!).toBeLessThanOrEqual(80);
    expect(excerpt.relevance!).toBeLessThan(full.relevance!);
    expect(excerpt.relevanceReasons.join(" ")).toMatch(/Only an excerpt/);
  });
  it("counts skills their confirmed facts show", () => {
    const facts = [{ kind: "project" as const, title: "Survey", organization: "", detail: "Built an Excel model" }];
    expect(rank("Requirements:\n- Excel\n- SQL", {}, { facts }).relevanceReasons.join(" ")).toMatch(/1 of the 2 skills/);
  });
});
