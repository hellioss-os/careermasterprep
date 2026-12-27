import { describe, expect, it } from "vitest";
import { careerStage, familiesOf, looksRelevant } from "@/lib/discovery/select";

describe("kind of work", () => {
  it.each([
    ["Associate Consultant, September 2027", null, ["consulting"]],
    ["Strategy & Operations Associate", null, ["strategy", "operations"]],
    ["Business Analyst", null, ["business analysis"]],
    ["Data Analyst Intern", null, ["data"]],
    ["Commercial Associate, Savings", null, ["commercial"]],
    ["FP&A Analyst", null, ["business analysis", "finance"]],
    ["Supply Chain Trainee", null, ["operations"]],
    ["Graduate Programme 2027", "Finance", ["finance"]],
    ["Graduate Programme 2027", "Engineering", []],
    ["Graduate Programme 2027", null, []],
    ["Software Engineer", "Strategy", []],
    ["SAP Consultant", null, []],
    ["SOC Analyst", null, []],
    ["Legal Counsel, Commercial", null, []],
    ["Sales Assistant", null, []],
    ["Recruitment Consultant", null, []],
    ["Tax & Legal Intern, Business Tax", null, ["finance"]],
    ["Quantitative Trader", null, []],
  ])("%s in %s", (title, department, expected) => expect(familiesOf(title, department)).toEqual(expected));
});

it("leaves out manual and shift work under an office word", () => {
  for (const title of ["Daily Worker - Operational and Support Staff", "Operations Crew", "Machine Operator", "Fleet Assistant"]) expect(familiesOf(title, "Operations"), title).toEqual([]);
  expect(familiesOf("Operations Analyst")).toContain("operations");
});

describe("career stage", () => {
  it.each([
    ["Consulting Intern", null, "early"],
    ["Graduate Consultant", null, "early"],
    ["Business Analyst", 3, "early"],
    ["Associate", 0, "early"],
    ["Consultant", 2, "early"],
    ["Consultant", null, "unclear"],
    ["SR&T Consultant", null, "unclear"],
    ["Sr. Analyst", null, "senior"],
    ["Consultant", 4, "senior"],
    ["Business Analyst", 5, "senior"],
    ["Consultant (experienced)", 1, "senior"],
    ["Senior Associate", null, "senior"],
    ["Enterprise Account Executive", null, "senior"],
    ["Account Executive, SME", null, "unclear"],
    ["Sr. Analyst", null, "senior"],
    ["Associate Director", null, "senior"],
    ["Account Manager", null, "senior"],
    ["Principal Consultant", null, "senior"],
    ["Head of Strategy", null, "senior"],
    ["Internship, Office of the Managing Director", null, "early"],
    ["Internship Programme Manager", null, "senior"],
    ["Graduate Recruitment Manager", null, "senior"],
    ["Chief of Staff", null, "unclear"],
    ["Product Management Intern to the Head of Sales", null, "early"],
    ["Praktikant Strategie", null, "early"],
    ["Stage - Consultant(e) F/H", null, "early"],
  ] as const)("%s asking %s years is %s", (title, years, expected) => expect(careerStage(title, years)).toBe(expected));
});

describe("what is kept", () => {
  const job = { title: "Strategy Analyst", department: null, countries: ["GB"] };
  it("needs the right work, stage and place", () => {
    expect(looksRelevant(job)).toBe(true);
    expect(looksRelevant({ ...job, countries: ["US", "SG"] })).toBe(true);
    expect(looksRelevant({ ...job, countries: ["US"] })).toBe(false);
    expect(looksRelevant({ ...job, countries: [] })).toBe(false);
    expect(looksRelevant({ ...job, title: "Senior Strategy Analyst" })).toBe(false);
    expect(looksRelevant({ ...job, title: "Consulting talent pool" })).toBe(false);
    expect(looksRelevant({ ...job, title: "Elevator Case Workshop for consultants" })).toBe(false);
  });
});
