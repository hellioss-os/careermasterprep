import { describe, expect, it } from "vitest";
import { INPUTS, renyahRaya as script } from "@/content/interview/renyah-raya";

const channels = ["traditional", "minimarkets", "online"] as const;
const sum = (ns: number[]) => ns.reduce((a, b) => a + b, 0);
const rows = (id: string) => script.exhibits.find((e) => e.id === id)!.groups.flatMap((g) => g.rows);
const row = (id: string, label: string) => rows(id).find((r) => r.label === label)!.values;
const near = (actual: number[], expected: number[]) => actual.forEach((n, i) => expect(n).toBeCloseTo(expected[i]!, 6));

/** Rp billion. Million packs times Rp a pack is Rp million, so divide by 1,000. */
const year = (y: 0 | 1) => {
  const gross = (c: (typeof channels)[number]) => (INPUTS.packs[c][y] * INPUTS.listPrice) / 1000;
  const packs = sum(channels.map((c) => INPUTS.packs[c][y]));
  const grossSales = sum(channels.map(gross));
  const trade = sum(channels.map((c) => gross(c) * INPUTS.tradeSpend[c][y]));
  const make = (packs * INPUTS.makeCost[y]) / 1000;
  const delivery = sum(channels.map((c) => (INPUTS.packs[c][y] * INPUTS.delivery[c]) / 1000));
  const net = grossSales - trade;
  return { packs, grossSales, trade, net, make, delivery, fixed: INPUTS.fixedCost[y], profit: net - make - delivery - INPUTS.fixedCost[y] };
};
const [before, after] = [year(0), year(1)];
const perPack = (c: (typeof channels)[number], y: 0 | 1) => INPUTS.listPrice * (1 - INPUTS.tradeSpend[c][y]) - INPUTS.makeCost[y] - INPUTS.delivery[c];
const extraPackEarns = INPUTS.listPrice * (1 - INPUTS.minimarketFixedTerms) - INPUTS.makeCost[1] - INPUTS.delivery.minimarkets;
const promoNet = ([spend, packs]: readonly [number, number]) => (packs * extraPackEarns) / 1000 - spend;
const target = (step: string, check: string) => script.steps.find((s) => s.id === step)!.checks.find((c) => c.id === check)!.target!.value / 1e9;
const model = script.modelAnswer.map((m) => m.body).join(" ");

describe("Renyah Raya figures", () => {
  it("adds up in the profit statement", () => {
    const pairs = [
      ["Gross sales at list price", "grossSales"], ["Trade spend", "trade"], ["Net sales", "net"], ["Ingredients and packaging", "make"],
      ["Delivery", "delivery"], ["Fixed costs", "fixed"], ["Operating profit", "profit"], ["Packs sold", "packs"],
    ] as const;
    for (const [label, key] of pairs) near(row("profit-statement", label), [before[key], after[key]]);
    expect(rows("profit-statement")).toHaveLength(pairs.length);
  });

  it("matches the inputs in the channel exhibit", () => {
    const groups = script.exhibits.find((e) => e.id === "channel-split")!.groups;
    channels.forEach((c, i) => {
      near(groups[0]!.rows[i]!.values, [...INPUTS.packs[c]]);
      near(groups[1]!.rows[i]!.values, INPUTS.tradeSpend[c].map((r) => r * 100));
      near(groups[2]!.rows[i]!.values, [perPack(c, 0), perPack(c, 1)]);
    });
    // Earnings per pack less fixed costs must give the same profit as the statement.
    for (const y of [0, 1] as const) {
      expect(sum(channels.map((c) => (INPUTS.packs[c][y] * perPack(c, y)) / 1000)) - INPUTS.fixedCost[y]).toBeCloseTo([before, after][y]!.profit, 6);
    }
  });

  it("adds up in the promotions exhibit and explains the whole minimarket rate", () => {
    const { priceCuts, multiBuy, displays } = INPUTS.promotions;
    near(row("promotions", "Weekly price cuts"), [...priceCuts]);
    near(row("promotions", "Multi-buy offer"), [...multiBuy]);
    near(row("promotions", "Front-of-store displays"), [...displays]);
    const spend = priceCuts[0] + multiBuy[0] + displays[0];
    near(row("promotions", "Total"), [spend, priceCuts[1] + multiBuy[1] + displays[1]]);
    const gross = (INPUTS.packs.minimarkets[1] * INPUTS.listPrice) / 1000;
    expect(spend / gross + INPUTS.minimarketFixedTerms).toBeCloseTo(INPUTS.tradeSpend.minimarkets[1], 6);
    expect(extraPackEarns).toBeCloseTo(1500, 6);
  });

  it("checks answers against the right values", () => {
    const extraTrade = ((INPUTS.packs.minimarkets[1] * INPUTS.listPrice) / 1000) * (INPUTS.tradeSpend.minimarkets[1] - INPUTS.tradeSpend.minimarkets[0]);
    expect(target("analysis", "trade-spend-cost")).toBeCloseTo(extraTrade, 6);
    expect(target("second-exhibit", "price-cut-loss")).toBeCloseTo(-promoNet(INPUTS.promotions.priceCuts), 6);
  });

  it("explains the fall in profit completely in the model answer", () => {
    const extraTrade = target("analysis", "trade-spend-cost");
    const ingredients = (after.packs * (INPUTS.makeCost[1] - INPUTS.makeCost[0])) / 1000;
    const fixed = INPUTS.fixedCost[1] - INPUTS.fixedCost[0];
    const growth = sum(channels.map((c) => ((INPUTS.packs[c][1] - INPUTS.packs[c][0]) * perPack(c, 0)) / 1000));
    expect(growth - extraTrade - ingredients - fixed).toBeCloseTo(after.profit - before.profit, 6);
    expect([extraTrade, ingredients, fixed, growth].map((n) => +n.toFixed(1))).toEqual([21, 10, 3.5, 10.5]);
    for (const text of ["Rp 24 billion", "Rp 21 billion", "Rp 10 billion", "Rp 3.5 billion", "Rp 10.5 billion"]) {
      expect(script.modelAnswer.map((m) => m.heading + m.body).join(" ")).toContain(text);
    }
  });

  it("states the right growth, margins and final answer in the model answer", () => {
    const pct = (n: number, digits = 0) => `${(n * 100).toFixed(digits)}%`;
    expect(model).toContain(`grew by ${pct(after.grossSales / before.grossSales - 1)}`);
    expect(model).toContain(`Trade spend grew by ${pct(after.trade / before.trade - 1)}`);
    expect(model).toContain(`from ${pct(before.profit / before.net, 1)} to ${pct(after.profit / after.net, 1)} of net sales`);

    const { priceCuts, multiBuy, displays } = INPUTS.promotions;
    expect([priceCuts, multiBuy, displays].map((p) => +promoNet(p).toFixed(1))).toEqual([-10.8, -1.2, 2.4]);
    const saved = -promoNet(priceCuts) - promoNet(multiBuy);
    expect(model).toContain(`adds Rp ${saved.toFixed(0)} billion and brings profit to Rp ${(after.profit + saved).toFixed(0)} billion`);

    const lost = priceCuts[1] + multiBuy[1];
    expect(model).toContain(`the ${after.packs - lost} million packs that remain`);
    const rise =
      (INPUTS.priceRise *
        (INPUTS.packs.traditional[1] * (1 - INPUTS.tradeSpend.traditional[1]) +
          (INPUTS.packs.minimarkets[1] - lost) * (1 - INPUTS.minimarketFixedTerms) +
          INPUTS.packs.online[1] * (1 - INPUTS.tradeSpend.online[1]))) /
      1000;
    expect(model).toContain(`about Rp ${rise.toFixed(1)} billion`);
    const final = after.profit + saved + rise;
    expect(model).toContain(`about Rp ${final.toFixed(1)} billion`);
    expect(Math.round(final)).toBe(INPUTS.targetProfit);
  });

  it("gives matching figures in the answers to questions", () => {
    const fact = (id: string) => script.facts.find((f) => f.id === id)!.answer;
    expect(fact("price")).toContain("5,000");
    expect(fact("goal")).toContain(`${INPUTS.targetProfit} billion`);
    expect(fact("ingredients")).toContain("from Rp 2,400 to Rp 2,500");
    expect(fact("fixed")).toContain(`Rp ${INPUTS.fixedCost[1] - INPUTS.fixedCost[0]} billion`);
    const promoRate = INPUTS.tradeSpend.minimarkets.map((r) => Math.round((r - INPUTS.minimarketFixedTerms) * 100));
    expect(fact("promotion-split")).toContain(`from ${promoRate[0]}% to ${promoRate[1]}%`);
  });
});
