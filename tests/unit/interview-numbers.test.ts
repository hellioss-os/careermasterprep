import { describe, expect, it } from "vitest";
import { findTarget, parseAmounts } from "@/lib/interview/numbers";

const money = { value: 1.2e9, kind: "amount", bareScale: 1e9 } as const;
const share = { value: 0.12, kind: "ratio" } as const;

describe("reading amounts", () => {
  it.each(["Rp 1.2 billion", "1,200 million", "1.200.000.000", "1,200,000,000", "1,2 miliar", "IDR 1.2bn", "Rp1.200 juta", "1.2", "1,2 M", "about 1.21 billion", "it is 24 x 50 = 1.2 billion."])(
    "accepts %s as Rp 1.2 billion",
    (text) => expect(findTarget(text, money)).not.toBeNull(),
  );
  it.each(["12 billion", "1.2 million", "Rp 1.4 billion", "1.2%", "120", "none", ""])("does not accept %s as Rp 1.2 billion", (text) =>
    expect(findTarget(text, money)).toBeNull(),
  );
  it.each(["12%", "0.12", "0,12", "12 percent", "12 persen", "12", "roughly 12.1%"])("accepts %s as 12%", (text) => expect(findTarget(text, share)).not.toBeNull());
  it.each(["1.2%", "20%", "12 million"])("does not accept %s as 12%", (text) => expect(findTarget(text, share)).toBeNull());
  it("keeps the sentence full stop out of the number", () => {
    expect(parseAmounts("We lost 21. Then 5,000 more.").map((a) => a.readings)).toEqual([[21], [5000, 5]]);
  });
});
