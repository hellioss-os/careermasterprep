import { describe, expect, it } from "vitest";
import { ONLY_EXCERPT, readSnippet } from "@/lib/discovery/leads/snippet";
import { rankPosting, type Seeker } from "@/lib/discovery/rank";
import { findRequirements, toStored } from "@/lib/jobs/requirements";

const read = (excerpt: string) => readSnippet(excerpt, { sourceName: "Search excerpt of LinkedIn", url: "https://sg.linkedin.com/jobs/view/1", postedOn: null, checkedOn: "2026-12-27", countries: ["SG"] });

describe("sponsorship in an excerpt", () => {
  it("counts only when a whole sentence says so plainly", () => {
    expect(read("Join our team. Visa sponsorship is available for this role. Apply now.").status).toBe("explicit");
    expect(read("We are unable to provide visa sponsorship for this role.").status).toBe("none");
  });
  it.each([
    ["nothing at all", "Work with clients on strategy."],
    ["a sentence that is cut off", "Visa sponsorship is available for ..."],
    ["the end of a sentence", "... visa sponsorship is available for this role. Apply now."],
    ["a demand for a right to work", "You must have the right to work in Singapore."],
    ["citizens only", "Only Singapore citizens may apply."],
    ["a maybe", "Sponsorship may be available."],
  ])("stays unknown for %s, and says that only an excerpt is known", (_, text) => {
    const s = read(text);
    expect(s.status).toBe("unknown");
    expect(s.evidence[0]!.claim).toBe(ONLY_EXCERPT);
  });
});

describe("a vacancy known from an excerpt", () => {
  const person: Seeker = { targetRoles: ["Consultant"], targetIndustries: [], targetLocations: [], targetCountries: ["SG"], nationality: "ID", workAuthorizations: [{ country: "Singapore", status: "needs_sponsorship" }], languages: [], graduationMonth: "2027-08", experienceYears: 0, facts: [] };
  const rank = (text: string) => {
    const requirements = toStored(findRequirements(text));
    return rankPosting({ title: "Graduate Consultant", department: null, countries: ["SG"], sector: null, sponsorship: read(text), requirements, skills: [], textKind: "snippet" }, person);
  };
  it.each([
    ["years", "At least 7 years of experience in consulting."],
    ["graduation", "Open to students graduating between September 2025 and July 2026."],
    ["citizens", "Only Singapore citizens may apply."],
    ["a right to work", "You must have the right to work in Singapore."],
    ["a refusal", "We are unable to provide visa sponsorship for this role."],
  ])("is not ruled out by %s, and shows the words", (_, text) => {
    const r = rank(text);
    expect(r.group).toBe("unverified");
    expect(r.reasons.join(" ")).toContain(text.slice(0, 30));
    expect(r.reasons.join(" ")).toMatch(/Only a short excerpt/);
  });
  it("is sponsored when the excerpt plainly says so", () => expect(rank("Visa sponsorship is available for this role.").group).toBe("sponsored"));
  it("is never called silent about sponsorship", () => {
    const reasons = rank("Work with clients.").reasons.join(" ");
    expect(reasons).not.toMatch(/does not say whether it sponsors/);
    expect(reasons).toMatch(/Only a short excerpt/);
  });
});
