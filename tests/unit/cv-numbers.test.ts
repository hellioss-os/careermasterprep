import { describe, expect, it } from "vitest";
import { parseDates, isUnfinished, sameDates } from "@/lib/cv/dates";
import { numbersIn, numbersNotIn } from "@/lib/cv/numbers";

const missing = (claim: string, ...facts: string[]) => numbersNotIn(claim, facts).map((n) => n.text);

describe("numbers that mean the same", () => {
  it.each([
    ["Served 1,000 customers", "served 1000 customers"],
    ["Served 1k customers", "Melayani 1.000 pelanggan"],
    ["Cut costs by 25%", "costs fell 25 percent"],
    ["Cut costs by 25 per cent", "menekan biaya 25 persen"],
    ["Raised IDR 500 million", "Raised Rp 500 juta"],
    ["Raised Rp500 juta", "raised Rp 500,000,000"],
    ["Raised Rp 500.000.000", "raised IDR500m"],
    ["A USD 2.5 million budget", "a $2.5M budget"],
    ["Budget of Rp 5 miliar", "Budget of Rp 5 M"],
    ["Rp 1,5 miliar", "IDR 1.5 billion"],
    ["Saved S$3k", "saved SGD 3,000"],
    ["Rp 750 ribu", "Rp750rb"],
    ["Team of five", "Team of 5"],
    ["Twenty-five interviews", "25 interviews"],
    ["Mewawancarai dua puluh lima toko", "interviewed 25 stores"],
    ["Two hundred responses", "200 responses"],
    ["Dua belas anggota", "12 members"],
    ["1st place", "First place"],
    ["Won 1st place", "Juara 1"],
    ["Doubled sign-ups", "2x sign-ups"],
    ["Interviewed 20+ stores", "Interviewed more than 20 stores"],
    ["Interviewed 20 stores", "Interviewed 20+ stores"],
    ["Grew 10–15%", "grew 10-15%"],
    ["GPA 3.75", "IPK 3,75"],
  ])("%s = %s", (claim, fact) => expect(missing(claim, fact)).toEqual([]));
});

describe("numbers that no fact states", () => {
  it.each([
    ["Served 1,200 customers", "served 1000 customers", "1,200"],
    ["Cut costs by 25%", "talked to 25 people", "25%"],
    ["Talked to 25 people", "cut costs by 25%", "25"],
    ["Raised IDR 500 million", "raised Rp 50 juta", "IDR 500 million"],
    ["Raised USD 500", "raised Rp 500", "USD 500"],
    ["Raised S$500", "raised US$500", "S$500"],
    ["Up 5 percentage points", "up 5%", "5 percentage points"],
    ["Led a team of six", "a team of 5", "six"],
    ["Won first place", "Won second place", "first"],
    ["Interviewed 20+ stores", "Interviewed 20 stores", "20+"],
    ["Interviewed more than 20 stores", "Interviewed 20 stores", "20"],
    ["Reached hundreds of students", "Reached 120 students", "hundreds"],
    ["Tripled sales", "Doubled sales", "Tripled"],
    ["Beat the Q3 target", "Beat the Q2 target", "Q3"],
    ["Rp 5 miliar", "Rp 5 juta", "Rp 5 miliar"],
    ["Rp500rb", "Rp 500", "Rp500rb"],
  ])("%s, from %s", (claim, fact, expected) => expect(missing(claim, fact)).toEqual([expected]));

  it("looks in every cited fact and reports only what is missing", () => {
    expect(missing("Surveyed 40 stores and raised sales 12% in 2025", "40 stores", "Jun 2025")).toEqual(["12%"]);
  });
  it("does not add up or work out figures", () => expect(missing("Surveyed 30 stores", "10 stores in Bandung", "20 stores in Jakarta")).toEqual(["30"]));
  it("leaves words alone that only look like numbers", () => {
    expect(numbersIn("One of the first interns, second-year B2B student, COVID-19 plan, S1 degree")).toEqual([]);
  });
});

describe("dates", () => {
  it.each([
    ["Jun 2025 – Aug 2025", "June 2025", "August 2025"],
    ["Jun – Aug 2025", "Juni 2025", "Agustus 2025"],
    ["06/2025 - 08/2025", "Jun 2025", "Aug 2025"],
    ["Aug 2023 – Expected Aug 2027", "Aug 2023", "Aug 2027"],
    ["2023 – present", "2023", "Sekarang"],
    ["Aug 2025", "Aug 2025", "Aug 2025"],
  ])("%s is %s to %s", (claim, start, end) => expect(sameDates(claim, start, end)).toBe(true));
  it.each([
    ["Jun 2025 – Sep 2025", "Jun 2025", "Aug 2025"],
    ["2025", "Jun 2025", "Aug 2025"],
    ["Jun 2025 – Present", "Jun 2025", ""],
    ["Summer 2025", "Winter 2025", ""],
    ["Aug 2025", "Jun 2025", "Aug 2025"],
  ])("%s is not %s to %s", (claim, start, end) => expect(sameDates(claim, start, end)).toBe(false));
  it("reads a year range and a month range", () => {
    expect(parseDates("2025-26").points.map((p) => p.year)).toEqual([2025, 2026]);
    expect(parseDates("2025-06").points).toEqual([{ year: 2025, month: 6, present: false }]);
  });
  it("knows what is unfinished", () => {
    expect(["Expected Aug 2027", "Aug 2027", "Present", "2027"].map((d) => isUnfinished(d, "2026-12-26"))).toEqual([true, true, true, true]);
    expect(["Aug 2026", "2026", "", "Dec 2026"].map((d) => isUnfinished(d, "2026-12-26"))).toEqual([false, false, false, false]);
  });
});
