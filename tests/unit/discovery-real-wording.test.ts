import { describe, expect, it } from "vitest";
import { careerStage, yearsAsked } from "@/lib/discovery/select";
import { readSponsorship, rightsRule, UNREAD } from "@/lib/discovery/sponsorship";
import { findRequirements, toStored } from "@/lib/jobs/requirements";

// Sentences as employers wrote them. Each one was read wrongly before.
const read = (text: string, countries = ["GB"]) => readSponsorship(text, { sourceName: "Test", url: "https://example.com/1", postedOn: null, checkedOn: "2026-12-27", countries });

describe("answers in a form", () => {
  const form = (sponsorship: string, clearance = "No") => `Travel Requirements Up to 20% Available for Work Visa Sponsorship? ${sponsorship} Government Clearance Required? ${clearance} Job Posting End Date Are you ready to make a difference?`;
  it("reads yes and no, word for word", () => {
    expect(read(form("Yes"), ["SG"])).toMatchObject({ status: "explicit", evidence: [{ excerpt: "Available for Work Visa Sponsorship? Yes" }] });
    expect(read(form("No"), ["SG"])).toMatchObject({ status: "none", evidence: [{ excerpt: "Available for Work Visa Sponsorship? No" }] });
    expect(read("Available for Work Visa Sponsorship: YES")).toMatchObject({ status: "explicit" });
  });
  it("shows a bare clearance field and rules nobody out by it", () => {
    expect(read(form("Yes", "Yes"), ["SG"])).toMatchObject({ status: "explicit", evidence: [{}, { claim: UNREAD, excerpt: "Government Clearance Required? Yes" }] });
    expect(read(form("", "Yes"), ["SG"])).toMatchObject({ status: "unknown", evidence: [{ claim: UNREAD }] });
    expect(read(form("No", "Yes"), ["SG"]).status).toBe("none");
  });
  it("tells the job page the same", () => {
    expect(findRequirements(form("Yes")).sponsorship?.offered).toBe(true);
    expect(findRequirements(form("No")).sponsorship?.offered).toBe(false);
    expect(findRequirements(form("", "")).sponsorship?.offered ?? null).toBeNull();
    expect(findRequirements(form("Yes")).workAuthorization).toBeNull();
  });
  it("leaves an empty answer unknown", () => expect(read(form("", "")).status).toBe("unknown"));
  it("does not take an answer about clearance for one about sponsorship", () => expect(read("Available for Work Visa Sponsorship? Government Clearance Required? Yes Job Posting End Date").status).not.toBe("none"));
});

describe("offers", () => {
  it("Barclays: a visa for those who meet the government's own rules", () => {
    const text = `Barclays will accept applications from candidates who require visa sponsorship to work in the UK and will provide a skilled worker visa for successful applicants if they meet the Home Office’s eligibility criteria for a skilled worker visa.\n\nSuccessful applicants who are not eligible to receive a skilled worker visa, and who we are therefore unable to secure a skilled worker visa for, will be required to have their own legal right to work in the UK on a full-time basis from August 2027.`;
    expect(read(text)).toMatchObject({ status: "explicit" });
  });
});

describe("rules that shut nobody out", () => {
  it.each([
    "Some posts are restricted to sole UK Nationals for security reasons; therefore, you may be asked about your citizenship in the application process.",
    "Employees are authorized to work remotely.",
    "We comply with all applicable laws and regulations on non-discrimination in employment (and recruitment), as well as work authorization and employment eligibility verification requirements.",
    "There are a number of checks which may be conducted including police checks, right to work checks, and/or reference checks.",
    "You are open to national and international mobility.",
    "Candidates must be able to satisfy any applicable immigration, visa and work authorisation requirements necessary to undertake such travel.",
    "Mandatory to be enrolled at a Dutch university (or EU-university for EU passport holders).",
  ])("%s", (text) => expect(read(text).status).toBe("unknown"));
  it("an EU citizen, or the permit, is still a rule", () => {
    expect(rightsRule(read("EU citizen or in possession of EU work permit.", ["DE"]))).toBe("right_to_work");
    expect(rightsRule(read("What you bring:\n- EU citizen or in possession of EU work permit.\n- Fluent German", ["DE"]))).toBe("right_to_work");
  });
  it("citizens, or people with the right to work, is about the right to work", () => {
    expect(rightsRule(read("In order to make an application as a graduate, you must hold a British or Irish passport, or hold the correct permissions to live and work in Jersey."))).toBe("right_to_work");
    expect(rightsRule(read("We can only consider Swiss citizens, EU nationals or people who have the legal right to live and work in Switzerland.", ["CH"]))).toBe("right_to_work");
  });
});

describe("plain refusals and rules", () => {
  it("are read as such", () => {
    expect(rightsRule(read("This role is limited to persons with indefinite right to work in the United Kingdom."))).toBe("right_to_work");
    expect(read("Unfortunately we are unable to obtain work permits/visas for this role.").status).toBe("none");
    expect(rightsRule(read("To apply you need to be a permanent resident or citizen of Australia or New Zealand.", ["AU"]))).toBe("citizens_or_pr");
    expect(rightsRule(read("Permanent resident or citizen of Australia at the time of application.", ["AU"]))).toBe("citizens_or_pr");
    expect(rightsRule(read("Successful applicants must: - Be Australian citizens. - Have good grades.", ["AU"]))).toBe("citizens");
  });
});

describe("experience and level", () => {
  const years = (text: string) => yearsAsked(toStored(findRequirements(text)));
  it("reads the plural and a range", () => {
    expect(years("Requirements:\n- Minimum 5 years working experiences in finance")).toBe(5);
    expect(years("Requirements:\n- Minimum 4-5 years' experience in a similar role")).toBe(4);
  });
  it.each(["Consultant - M/SM", "Risk Consulting (Managerial)", "Strategy MA/SM", "Medior Business Analyst", "Intermediate Analyst"])("not a first job: %s", (title) => expect(careerStage(title, null)).toBe("senior"));
  it.each(["Associate Consultant", "Business Analyst", "MA Graduate Programme"])("may be a first job: %s", (title) => expect(careerStage(title, null)).toBe("early"));
});
