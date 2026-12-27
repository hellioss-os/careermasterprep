import { describe, expect, it } from "vitest";
import { graduationFit } from "@/lib/discovery/graduation";
import { findRequirements, toStored } from "@/lib/jobs/requirements";

const TODAY = "2026-12-27";
const fit = (text: string, month: string | null = "2027-08", more: { title?: string; textKind?: "full" | "snippet" } = {}) => graduationFit({ title: "Graduate Consultant", requirements: toStored(findRequirements(text)), ...more }, month, TODAY);

describe("graduation", () => {
  it("compares the month with a stated window, and quotes it", () => {
    const text = "Your graduation date is expected to be between January 2026 and September 2027.";
    expect(fit(text)).toMatchObject({ verdict: "fits", quote: expect.stringContaining("January 2026") });
    expect(fit(text, "2028-06").verdict).toBe("does_not_fit");
    expect(fit(text, null)).toMatchObject({ verdict: "not_stated", quote: expect.stringContaining("January 2026") });
    expect(fit("Work with clients.")).toEqual({ verdict: "not_stated", quote: null });
  });
  it("reads the year of graduation in a title, and does not take the start of a programme for it", () => {
    expect(fit("", "2027-08", { title: "Associate, Strategy (2027 Graduates)" }).verdict).toBe("fits");
    expect(fit("", "2027-08", { title: "Associate, Strategy (2026 Graduates)" }).verdict).toBe("does_not_fit");
    expect(fit("", "2027-08", { title: "2028 Graduate Programme" }).verdict).toBe("not_stated");
  });
  it("rules out by year of study only when it is far off", () => {
    expect(fit("Open to final-year students.").verdict).toBe("fits");
    expect(fit("Open to penultimate-year students.", "2028-06").verdict).toBe("fits");
    expect(fit("Open to penultimate-year students.", "2027-02").verdict).toBe("does_not_fit");
    expect(fit("You are a penultimate-year or final-year student.", "2027-02").verdict).not.toBe("does_not_fit");
    expect(fit("Fresh graduates are welcome to apply.", "2029-08").verdict).toBe("not_stated");
  });
  it("never rules out from an excerpt", () => {
    const text = "Open to students graduating between September 2025 and July 2026.";
    expect(fit(text).verdict).toBe("does_not_fit");
    expect(fit(text, "2027-08", { textKind: "snippet" })).toMatchObject({ verdict: "not_stated", quote: expect.stringContaining("September 2025") });
    expect(fit(text, "2026-06", { textKind: "snippet" }).verdict).toBe("fits");
  });
});
