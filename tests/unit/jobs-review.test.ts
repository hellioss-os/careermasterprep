import { describe, expect, it } from "vitest";
import type { FactInput } from "@/lib/ai/types";
import type { FitGate } from "@/lib/domain/fit";
import { closingDay } from "@/lib/jobs/stated-date";
import { assess } from "@/lib/jobs/fit";
import type { Applicant, JobFacts } from "@/lib/jobs/gates";

// Cases found by an independent review: each once said something the posting or the person did not.
const nobody: Applicant = { targetRoles: [], targetLocations: [], targetIndustries: [], graduationMonth: null, languages: [], workAuthorizations: [], facts: [] };
const gate = (key: FitGate["key"], description: string, person: Partial<Applicant> = {}, over: Partial<JobFacts> = {}) =>
  assess({ title: null, company: null, location: null, employmentType: null, deadline: null, description, ...over }, { ...nobody, ...person }, "2026-12-26").gates.find((g) => g.key === key)!;
const education = (title: string, detail = ""): FactInput => ({ id: crypto.randomUUID(), kind: "education", title, organization: "", startDate: "", endDate: "", detail });
const needsSponsor = { workAuthorizations: [{ country: "Singapore", status: "needs_sponsorship" as const }] };

describe("sponsorship", () => {
  it("is not promised by a question or a request", () => {
    for (const text of ["Please state whether you require visa sponsorship.", "Applicants needing visa sponsorship should tell us."])
      expect(gate("sponsorship", text, needsSponsor).verdict, text).toBe("flag");
  });
  it("has nothing to do with sponsoring events", () => {
    expect(gate("sponsorship", "Work on sponsorship deals for sports events.", needsSponsor).verdict).toBe("unverified");
  });
  it("passes on a real offer and fails on a refusal", () => {
    for (const text of ["We sponsor work visas.", "Visa sponsorship is available.", "We can provide employment pass sponsorship for the right candidate."])
      expect(gate("sponsorship", text, needsSponsor).verdict, text).toBe("pass");
    for (const text of ["We cannot sponsor visas.", "We are unable to sponsor work passes.", "No sponsorship is available for this role."])
      expect(gate("sponsorship", text, needsSponsor, { location: "Singapore" }).verdict, text).toBe("fail");
  });
});

describe("right to work in more than one country", () => {
  const text = "Applicants must have the right to work without restriction.";
  const location = "Singapore, reporting to Jakarta";
  const both = (indonesia: "citizen_or_pr" | "needs_sponsorship", singapore: "citizen_or_pr" | "needs_sponsorship") => ({
    workAuthorizations: [
      { country: "Indonesia", status: indonesia },
      { country: "Singapore", status: singapore },
    ],
  });
  it("is met only when it is met everywhere the posting names", () => {
    const mixed = gate("work_authorization", text, both("citizen_or_pr", "needs_sponsorship"), { location });
    expect(mixed.verdict).toBe("flag");
    expect(mixed.reason).toMatch(/Singapore/);
    expect(gate("work_authorization", text, both("citizen_or_pr", "citizen_or_pr"), { location }).verdict).toBe("pass");
    expect(gate("work_authorization", text, both("needs_sponsorship", "needs_sponsorship"), { location }).verdict).toBe("fail");
  });
  it("is checked again when one country is not declared", () => {
    expect(gate("work_authorization", text, { workAuthorizations: [{ country: "Indonesia", status: "citizen_or_pr" }] }, { location }).verdict).toBe("flag");
  });
});

describe("degree and grade", () => {
  it("does not compare grades on different scales", () => {
    const post = "Minimum GPA of 3.5 out of 4.0.";
    expect(gate("degree", "Minimum GPA of 3.5.", { facts: [education("Bachelor of Business", "GPA 3.8/5.0")] }).verdict).toBe("flag");
    expect(gate("degree", post, { facts: [education("Bachelor of Business", "GPA 3.8/4.0")] }).verdict).toBe("pass");
  });
  it("reads that no degree is needed", () => {
    const diploma = { facts: [education("Diploma in Accounting")] };
    for (const text of ["No bachelor's degree required.", "A bachelor's degree is not required."]) expect(gate("degree", text, diploma).verdict, text).not.toBe("fail");
    expect(gate("degree", "Bachelor's degree required.", diploma).verdict).toBe("fail");
  });
  it("takes the level from the title, not from plans in the details", () => {
    expect(gate("degree", "Bachelor's degree required.", { facts: [education("High school diploma", "Preparing to apply for a degree in economics")] }).verdict).not.toBe("pass");
  });
});

describe("new graduates", () => {
  it("are not welcome when the posting says so", () => {
    for (const text of ["Not suitable for fresh graduates.", "Fresh graduates need not apply.", "This is not a fresh graduate role."])
      expect(gate("experience", text).verdict, text).toBe("flag");
    expect(gate("experience", "Fresh graduates are welcome to apply.").verdict).toBe("pass");
    expect(gate("experience", "No experience required. Fresh graduates welcome.").verdict).toBe("pass");
  });
});

describe("a deadline with a time", () => {
  it("is the last day it is still open where the person is", () => {
    expect(closingDay("2027-01-11T04:59:59Z", "America/New_York")).toBe("2027-01-10");
    expect(closingDay("2027-01-11T04:59:59Z", "Asia/Jakarta")).toBe("2027-01-11");
    expect(closingDay("2027-01-10T00:00:00+07:00", "Asia/Jakarta")).toBe("2027-01-09");
    expect(closingDay("2027-01-10T00:00:00", "Asia/Jakarta")).toBe("2027-01-09");
    expect(closingDay("2027-01-10T23:59", "Asia/Jakarta")).toBe("2027-01-10");
  });
  it("without a time is that day", () => {
    expect(closingDay("2027-01-10", "Asia/Jakarta")).toBe("2027-01-10");
    expect(closingDay("03/04/2027", "Asia/Jakarta")).toBeNull();
  });
});
