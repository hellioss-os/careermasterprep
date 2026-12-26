import { describe, expect, it } from "vitest";
import { sponsorshipSchema } from "@/lib/domain/mobility";
import { readSponsorship, rightsRule, withRegister } from "@/lib/discovery/sponsorship";

const source = { sourceName: "Test Board", url: "https://example.com/job/1", postedOn: "2026-12-01", checkedOn: "2026-12-26", countries: ["GB"] };
const read = (text: string, countries = ["GB"]) => readSponsorship(`About the role\nYou will work with clients.\n${text}`, { ...source, countries });

describe("the vacancy says sponsorship is available", () => {
  it.each([
    "Visa sponsorship is available for this role.",
    "We offer visa sponsorship for this position.",
    "We are able to provide visa sponsorship for this role.",
    "The company will sponsor a work visa for the successful candidate.",
    "We provide visa sponsorship and relocation support.",
    "- Visa sponsorship",
    "Visa sponsorship: yes",
    "This role is eligible for visa sponsorship.",
    "Benefits include visa sponsorship.",
    "We sponsor Employment Passes for this role.",
    "We can provide visa sponsorship, contingent upon eligibility.",
    "Company-sponsored residence visa and medical insurance will be provided.",
  ])("%s", (text) => {
    const result = read(text);
    expect(result.status).toBe("explicit");
    expect(text).toContain(result.evidence[0]!.excerpt);
    expect(result.evidence[0]).toMatchObject({ sourceUrl: source.url, sourceDate: "2026-12-01", checkedOn: "2026-12-26", jurisdiction: "GB" });
    expect(sponsorshipSchema.safeParse(result).success).toBe(true);
  });
});

describe("the vacancy says it does not sponsor", () => {
  it.each([
    "We are unable to offer visa sponsorship for this role.",
    "Unfortunately, we cannot sponsor visas at this time.",
    "This position does not offer visa sponsorship.",
    "Visa sponsorship is not available.",
    "No visa sponsorship.",
    "We are not able to provide sponsorship for this role.",
    "You must have the right to work in the UK without the need for sponsorship, now or in the future.",
    "Applicants who require visa sponsorship will not be considered.",
    "This role is not eligible for visa sponsorship.",
    "Please note that we don’t provide visa sponsorship.",
    "Candidates must be able to work in the UK without requiring visa sponsorship.",
    "We do not sponsor work permits for graduate roles.",
    "We welcome international applications, but we are unable to offer sponsorship for work permits.",
    "We are unable to offer visa sponsorship for this role in any of our locations.",
    "Example Systems does not anticipate providing sponsorship for employment visa status for this position",
    "The firm will not sponsor applicants for work visas.",
  ])("%s", (text) => {
    const result = read(text);
    expect(result.status).toBe("none");
    expect(text).toContain(result.evidence[0]!.excerpt);
  });
});

describe("words that settle nothing stay unknown and are shown", () => {
  it.each([
    "Please state whether you need visa sponsorship.",
    "Please let us know if you require sponsorship to work in the UK.",
    "Will you now or in the future require visa sponsorship?",
    "Do you need sponsorship for a work visa?",
    "Visa sponsorship may be available for exceptional candidates.",
    "Visa sponsorship is considered on a case-by-case basis.",
    "We can offer visa sponsorship for certain roles.",
    "We do sponsor visas! However, we aren't able to successfully sponsor visas for every role and every candidate.",
    "We cannot guarantee visa sponsorship.",
    "Not all roles are eligible for visa sponsorship.",
    "If you require visa sponsorship, include this in your application.",
    "We are a licensed sponsor.",
    "We offer visa sponsorship, but not for this role.",
    "Your need for visa sponsorship has no effect on our decision.",
  ])("%s", (text) => {
    const result = read(text);
    expect(result.status).toBe("unknown");
    expect(result.evidence.length).toBeLessThanOrEqual(3);
  });
  it("keeps the exact words of a request to applicants", () => {
    const text = "Please state whether you need visa sponsorship.";
    expect(read(text).evidence[0]!.excerpt).toBe(text);
  });
  it("calls a posting that says both unknown and shows both", () => {
    const result = read("We offer visa sponsorship for this role.\nWe cannot sponsor visas.");
    expect(result.status).toBe("unknown");
    expect(result.evidence).toHaveLength(2);
    expect(result.evidence[0]!.claim).toMatch(/different things/);
  });
  it("lets the next sentence take an offer back", () => {
    expect(read("We offer visa sponsorship. However, this is limited to senior roles.").status).toBe("unknown");
  });
});

describe("other uses of the word", () => {
  it.each([
    "We sponsor local sports teams.",
    "You will report to the project sponsor.",
    "We offer sponsorship for professional qualifications such as the CFA.",
    "You will manage sponsorship deals with event partners.",
    "Executive sponsorship is available for new projects.",
    "We are a global company with offices in 40 countries and support international mobility.",
    "We provide relocation support.",
    "We work with a diverse team from 30 nationalities.",
    "Study sponsorship available for employees.",
    "Experience with visa sponsorship is a plus.",
    "You will manage visa sponsorship for new employees.",
  ])("%s", (text) => expect(read(text)).toEqual({ status: "unknown", evidence: [] }));
});

describe("the right country", () => {
  it("ignores what is said about another one", () => {
    expect(read("We are unable to sponsor visas in the United States.").status).toBe("unknown");
    expect(read("We offer visa sponsorship in Germany.").status).toBe("unknown");
    expect(read("We offer visa sponsorship in the UK.").evidence[0]!.jurisdiction).toBe("GB");
  });
  it("does not refuse every country because one is refused", () => {
    expect(read("We cannot sponsor visas in the UK.", ["GB", "DE"]).status).toBe("unknown");
    expect(read("We cannot sponsor visas.", ["GB", "DE"]).status).toBe("none");
  });
});

describe("work rights", () => {
  it.each([
    ["Only Singapore citizens may apply.", ["SG"], "citizens"],
    ["Open to Singaporeans and PRs only.", ["SG"], "citizens_or_pr"],
    ["You must have the right to work in the UK.", ["GB"], "right_to_work"],
    ["Applicants must be Australian citizens or permanent residents, New Zealand citizens, or have valid long-term working rights for Australia.", ["AU"], "right_to_work"],
    ["Applicants must be a citizen of Australia or hold a valid work visa.", ["AU"], "right_to_work"],
  ])("%s", (text, countries, rule) => {
    const result = read(text, countries);
    expect(result.status).toBe("authorization_required");
    expect(rightsRule(result)).toBe(rule);
    expect(text).toContain(result.evidence[0]!.excerpt);
  });
  it("does not take a preference, a question or an equality statement for a rule", () => {
    expect(read("Do you have the right to work in the UK?").status).toBe("unknown");
    expect(read("We hire regardless of nationality or citizenship.").status).toBe("unknown");
    expect(read("Singaporeans preferred.", ["SG"]).status).toBe("unknown");
    expect(read("We are particularly interested in applicants who have a current right to work in Singapore.", ["SG"]).status).toBe("unknown");
  });
  it("reads sponsorship for some nationals only as a limit", () => {
    const result = read("Due to legal restrictions, immigration sponsorship is limited to citizens of EU member states.");
    expect(result.status).toBe("authorization_required");
    expect(rightsRule(result)).toBe("citizens");
  });
  it("shows both when a vacancy offers sponsorship and asks for a right to work", () => {
    const result = read("Note: Applicants must already be authorized to work in the country they are applying to. We can provide visa sponsorship, contingent upon eligibility.");
    expect(result.status).toBe("explicit");
    expect(result.evidence.map((e) => e.excerpt)).toEqual(["We can provide visa sponsorship, contingent upon eligibility.", "Note: Applicants must already be authorized to work in the country they are applying to."]);
  });
  it("prefers what is said about sponsorship", () => {
    expect(read("You must have the right to work in the UK.\nWe offer visa sponsorship for this role.").status).toBe("explicit");
    expect(read("You must have the right to work in the UK.\nWe cannot offer visa sponsorship.").status).toBe("none");
  });
});

describe("the official register", () => {
  const entry = { name: "Example Advisory Ltd", town: "London", rating: "Worker (A rating)" };
  const register = { url: "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers", date: "2026-12-24" };
  const add = (s: ReturnType<typeof read>, countries = ["GB"]) => withRegister(s, entry, register, "2026-12-26", countries);
  it("makes a silent UK vacancy possible, never more, and says what a licence is not", () => {
    const result = add(read("Nothing about permits."));
    expect(result.status).toBe("possible");
    expect(result.evidence[0]).toMatchObject({ sourceUrl: register.url, sourceDate: "2026-12-24", jurisdiction: "GB", excerpt: "" });
    expect(result.evidence[0]!.claim).toMatch(/not an offer/);
  });
  it("never overrides the vacancy, and counts only in the United Kingdom", () => {
    expect(add(read("We cannot sponsor visas.")).status).toBe("none");
    expect(add(read("We offer visa sponsorship.")).status).toBe("explicit");
    expect(add(read("You must have the right to work in the UK.")).status).toBe("authorization_required");
    expect(add(read("Nothing.", ["IE"]), ["IE"]).status).toBe("unknown");
    expect(withRegister(read("Nothing."), null, register, "2026-12-26", ["GB"]).status).toBe("unknown");
  });
});
