import { describe, expect, it } from "vitest";
import { SETS } from "@/content/assessments";
import { numerical } from "@/content/assessments/numerical";
import { verbalLogical } from "@/content/assessments/verbal-logical";
import { countCorrect, openQuestions, reviewQuestions } from "@/lib/assessments/score";

const column = (table: string, i: number) => numerical.tables[table]!.rows.map((r) => r.values[i]!);
const cell = (table: string, label: string, i = 0) => numerical.tables[table]!.rows.find((r) => r.label === label)!.values[i]!;
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const mean = (ns: number[]) => sum(ns) / ns.length;
const units = column("shop", 0);
const sales = sum(units.map((u, i) => u * column("shop", 1)[i]!));
const profit = sum(units.map((u, i) => u * (column("shop", 1)[i]! - column("shop", 2)[i]!)));
const passRate = (y: number) => (cell("hiring", "Passed the test", y) / cell("hiring", "Applied", y)) * 100;

const ANSWERS: Record<string, number> = {
  "tea-growth": (sum(column("tea", 3)) / sum(column("tea", 0)) - 1) * 100,
  "tea-share": (cell("tea", "Java", 3) / sum(column("tea", 3))) * 100,
  "tea-average": mean(numerical.tables.tea!.rows.find((r) => r.label === "Sumatra")!.values),
  "shop-profit": profit,
  "shop-margin": (profit / sales) * 100,
  "hiring-pass-rate": passRate(1) - passRate(0),
  "hiring-offer-rate": (cell("hiring", "Received an offer", 1) / cell("hiring", "Interviewed", 1)) * 100,
  "lines-time": 4 + (6000 - 4 * sum(column("lines", 0))) / cell("lines", "Line B"),
};

describe("numerical set", () => {
  it.each(numerical.questions.map((q) => [q.id, q] as const))("has exactly one right option for %s", (id, q) => {
    const matches = q.options.filter((o) => Math.abs(o.value! - ANSWERS[id]!) < 0.25);
    expect(matches.map((o) => o.id)).toEqual([q.answer]);
    for (const o of q.options) {
      const shown = Number(o.text.replaceAll(",", "").match(/\d+(\.\d+)?/)![0]) * (/\bfell\b/.test(o.text) ? -1 : 1);
      expect(shown).toBe(o.value);
    }
  });
});

describe("verbal and logical set", () => {
  const answer = (id: string) => {
    const q = verbalLogical.questions.find((x) => x.id === id)!;
    return q.options.find((o) => o.id === q.answer)!.text;
  };
  it("has one possible schedule", () => {
    const permute = (xs: string[]): string[][] => (xs.length ? xs.flatMap((x, i) => permute(xs.toSpliced(i, 1)).map((rest) => [x, ...rest])) : [[]]);
    const fits = permute(["Ana", "Budi", "Citra", "Dimas", "Eka"]).filter(
      (d) => d[2] === "Citra" && d.indexOf("Budi") === d.indexOf("Ana") + 1 && d.indexOf("Eka") < d.indexOf("Ana") && d[0] !== "Dimas",
    );
    expect(fits).toHaveLength(1);
    expect(answer("schedule")).toBe(fits[0]![1]);
  });
  it("continues the series by its rule", () => {
    const series = [3, 7, 15, 31];
    series.slice(1).forEach((n, i) => expect(n).toBe(series[i]! * 2 + 1));
    expect(answer("series")).toBe(String(series.at(-1)! * 2 + 1));
  });
});

describe("every set", () => {
  it.each(SETS.map((s) => [s.name, s] as const))("%s is well formed", (_, set) => {
    expect(set.questions).toHaveLength(8);
    expect(new Set(set.questions.map((q) => q.id)).size).toBe(8);
    for (const q of set.questions) {
      expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length);
      expect(new Set(q.options.map((o) => o.text)).size).toBe(q.options.length);
      expect(q.options.filter((o) => o.id === q.answer)).toHaveLength(1);
      expect(q.explanation.length).toBeGreaterThan(40);
      if (q.table) expect(set.tables[q.table]).toBeDefined();
    }
  });
  it.each(SETS.map((s) => [s.name, s] as const))("%s keeps answers out of open questions", (_, set) => {
    const sent = JSON.stringify(openQuestions(set));
    for (const key of ['"answer"', '"explanation"', '"value":']) expect(sent).not.toContain(key);
    for (const q of set.questions) expect(sent).not.toContain(q.explanation);
  });
  it("scores and reviews", () => {
    const right = Object.fromEntries(numerical.questions.map((q) => [q.id, q.answer]));
    expect(countCorrect(numerical, right)).toBe(8);
    expect(countCorrect(numerical, { "tea-growth": "a", "tea-share": "c" })).toBe(1);
    expect(reviewQuestions(numerical, { "tea-growth": "a" })[0]).toMatchObject({ answer: "b", chosen: "a" });
    expect(reviewQuestions(numerical, {})[0]!.chosen).toBeNull();
  });
});
