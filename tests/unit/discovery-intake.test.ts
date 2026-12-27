import { describe, expect, it } from "vitest";
import { intakeOver } from "@/lib/discovery/intake";
import { inLines, readJobPage, saysExpired } from "@/lib/discovery/job-page";
import { sameText, textKey } from "@/lib/discovery/text-key";

const today = "2026-12-27";
describe("a programme whose time has passed", () => {
  it.each(["Off-Cycle Internship (Jul - Dec 25)", "Analyst, October 2026 Intake", "Internship June/July 2026 Intake", "Auditor Junior Valladolid 2025", "Investment Intern (Summer 2026)", "Graduate Programme September 2026"])("%s", (title) => expect(intakeOver(title, today)).toBe(true));
  it("looks at the end of a period that runs into the next year", () => {
    expect(intakeOver("Winter 2026/27 Internship", "2027-01-15")).toBe(false);
    expect(intakeOver("Winter 2026/27 Internship", "2028-01-15")).toBe(true);
  });
  it.each(["Off-Cycle Internship (Jul - Dec 26)", "Graduate Programme 2027", "Business Analyst, Indonesia (2027)", "Internship January to June 2027", "Graduate 2027 (apply from October 2026)", "Consulting Analyst Program (6 months)", "Business Analyst", "Analyst 2026", "Marketing Intern - 12 month", "FY27 Graduate, August 2027 start", "Summer Internship 2026/27", "Winter 2026-27 Off-Cycle"])("not yet: %s", (title) => expect(intakeOver(title, today)).toBe(false));
});

describe("the same text", () => {
  const work = { consulting: ["analyse markets", "interview customers", "build a model", "present findings"], science: ["mix samples", "run a panel", "clean equipment", "record tastes"], site: ["inspect pumps", "read drawings", "order parts", "guide contractors"] };
  const body = (kind: keyof typeof work, city: string) => `Join our team in ${city}. ${Array.from({ length: 24 }, (_, i) => `In week ${i} you ${work[kind][i % 4]} with ${["a mentor", "two colleagues", "the lead"][i % 3]}.`).join(" ")} Apply for ${city} today.`;
  it("holds for one role in two cities and not for two roles with one title", () => {
    expect(sameText(textKey(body("consulting", "Leeds")), textKey(body("consulting", "Bristol")))).toBe(true);
    expect(sameText(textKey(body("science", "Singapore")), textKey(body("site", "Singapore")))).toBe(false);
    expect(sameText(null, null)).toBe(false);
  });
});

describe("pages", () => {
  const page = (posting: object, rest = "") => `<html><body><h1>Analyst</h1>${rest}<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "JobPosting", title: "Analyst", hiringOrganization: { name: "Contoso" }, description: "Work with clients on analysis. ".repeat(12), ...posting })}</script></body></html>`;
  it("finds the country when it stands first", () => {
    for (const place of ["SG, 048583", "Singapore, SG, 048583", "SG"]) expect(readJobPage(page({ jobLocation: { "@type": "Place", address: place } }), "https://jobs.example.com/job/1")!.places[0]!.country, place).toBe("SG");
  });
  it("writes the name of a country that stands alone", () => {
    const place = (address: string) => readJobPage(page({ jobLocation: { address } }), "https://jobs.example.com/job/1")!.places[0]!.text;
    expect([place("SG, 048583"), place("Dublin, IE, D02 YA40")]).toEqual(["Singapore", "Dublin, IE, D02 YA40"]);
  });
  it("takes a day off when the page counts to the day before", () => {
    const posting = { datePosted: "2026-12-01", validThrough: "2027-01-10", jobLocation: { address: "SG" } };
    expect(readJobPage(page(posting), "https://jobs.example.com/job/1")!.deadline).toBe("2027-01-10");
    expect(readJobPage(page({ ...posting, description: `${"Work with clients. ".repeat(12)} A job posting is effective until 11:59:59PM on the day BEFORE the listed job posting end date.` }), "https://jobs.example.com/job/1")!.deadline).toBe("2027-01-09");
  });
  it("tells an expired page from a page that says nothing", () => {
    expect(saysExpired("<html><body><h1>Sorry, this job is no longer available</h1></body></html>")).toBe(true);
    expect(saysExpired("<html><body>Just a moment... checking your browser</body></html>")).toBe(false);
  });
  it("breaks one long line at its headings and bullets, and leaves other texts alone", () => {
    const text = `We advise clients. ${"We work with many of them. ".repeat(30)}Key Responsibilities • Build models • Talk to clients Minimum Qualifications • Excel is required Preferred Qualifications • SQL`;
    const lines = inLines(text).split("\n");
    expect(lines).toEqual(expect.arrayContaining(["Key Responsibilities", "- Build models", "Minimum Qualifications", "- Excel is required", "Preferred Qualifications", "- SQL"]));
    expect(inLines("Short text • with a bullet")).toBe("Short text • with a bullet");
  });
});
