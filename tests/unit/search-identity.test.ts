import { describe, expect, it } from "vitest";
import { companyKey, companySpellings, findLeaders, titleKey, type Vacancy, titleWithoutPlace } from "@/lib/discovery/identity";

const at = (location: string | null, ...countries: string[]) => ({ location, countries });
let n = 0;
const v = (more: Partial<Vacancy>): Vacancy => ({ id: `id${++n}`, company: "Contoso", title: "Graduate Consultant 2027", location: null, countries: ["SG"], source: `s${n}`, rank: 1, open: true, firstSeen: n, ...more });
/** Which of the records each one points to, by position. */
const links = (records: Vacancy[]) => {
  const found = findLeaders(records);
  return records.map((r) => (found.get(r.id) ? records.findIndex((o) => o.id === found.get(r.id)) : null));
};

describe("one name for an employer", () => {
  it.each([
    ["PricewaterhouseCoopers", "PwC Singapore"],
    ["PT Unilever Indonesia Tbk", "Unilever"],
    ["Boston Consulting Group (BCG)", "BCG"],
    ["Ernst & Young LLP", "EY"],
    ["Contoso (UK) Limited", "Contoso Pte. Ltd."],
    ["KPMG in Singapore", "KPMG"],
    ["McKinsey & Company", "McKinsey"],
  ])("%s is %s", (a, b) => expect(companyKey(a)).toBe(companyKey(b)));
  it.each([
    ["Bank Indonesia", "Bank Mandiri"],
    ["Bank of Singapore", "Bank"],
    ["Contoso Capital", "Contoso Foods"],
    ["Air Asia", "Air New Zealand"],
  ])("%s is not %s", (a, b) => expect(companyKey(a)).not.toBe(companyKey(b)));
  it("finds the other spellings of a brand", () => {
    expect(companySpellings("PwC")).toContain("pricewaterhousecoopers");
    expect(companySpellings("Contoso")).toEqual(["Contoso"]);
  });
});

describe("one key for a title", () => {
  it.each([
    ["Associate, Internship, Singapore (2027)", "Internship Associate 2027"],
    ["Graduate Programme 2027 – Strategy", "Strategy Graduate Program (2027)"],
    ["Business Analyst (m/f/d)", "Business Analyst"],
    ["R-20331 Business Analyst", "Business Analyst"],
  ])("%s is %s", (a, b) => expect(titleKey(a, at("Singapore", "SG"))).toBe(titleKey(b, at(null, "SG"))));
  it.each([
    ["Graduate Consultant 2027", "Graduate Consultant 2028"],
    ["Graduate Consultant, September 2027", "Graduate Consultant, March 2027"],
    ["Business Analyst", "Senior Business Analyst"],
    ["Consultant, Tax", "Consultant, Deals"],
  ])("%s is not %s", (a, b) => expect(titleKey(a, at(null, "SG"))).not.toBe(titleKey(b, at(null, "SG"))));
});

describe("records of one vacancy", () => {
  it("are led by the employer's own page, then a feed, then a search result", () => {
    expect(links([v({ rank: 3 }), v({ rank: 1 }), v({ rank: 0 })])).toEqual([2, 2, null]);
    expect(links([v({ rank: 3, firstSeen: 1 }), v({ rank: 1, firstSeen: 9 })])).toEqual([1, null]);
  });
  it("are not two intakes, cities, countries or employers", () => {
    expect(links([v({}), v({ title: "Graduate Consultant 2028" })])).toEqual([null, null]);
    expect(links([v({ location: "London", countries: ["GB"] }), v({ location: "Manchester, UK", countries: ["GB"] })])).toEqual([null, null]);
    expect(links([v({}), v({ countries: ["GB"] })])).toEqual([null, null]);
    expect(links([v({}), v({ company: "Fabrikam" })])).toEqual([null, null]);
  });
  it("may name the city in different ways, or not at all", () => {
    const gb = { countries: ["GB"] };
    expect(links([v({ ...gb, location: "London" }), v({ ...gb, location: "London Area, United Kingdom" }), v({ ...gb, location: "Greater London, England, United Kingdom" }), v(gb)])).toEqual([null, 0, 0, 0]);
    expect(links([v({ countries: ["ID"], location: "Jakarta" }), v({ countries: ["ID"], location: "Jakarta Selatan, DKI Jakarta" })])).toEqual([null, 0]);
  });
  it("stay apart when a record without a city could be either of two", () => {
    const gb = { countries: ["GB"], source: "feed" };
    expect(links([v({ ...gb, location: "London" }), v({ ...gb, location: "Leeds" }), v({ countries: ["GB"], rank: 3 })])).toEqual([null, null, null]);
  });
  it("of one feed are separate, and one of a board under two numbers is not", () => {
    expect(links([v({ source: "a" }), v({ source: "a" })])).toEqual([null, null]);
    expect(links([v({ source: "linkedin", rank: 3 }), v({ source: "linkedin", rank: 3 })])).toEqual([null, 0]);
  });
  it("go over to the next one when the leader closes, and the closed one follows", () => {
    expect(links([v({ rank: 0, open: false }), v({ rank: 3 }), v({ rank: 1 })])).toEqual([2, 2, null]);
    expect(links([v({ rank: 0, open: false }), v({ rank: 3, open: false })])).toEqual([null, null]);
  });
  it("without a country are left alone", () => expect(links([v({ countries: [] }), v({ countries: [] })])).toEqual([null, null]));
});

describe("a title that ends with its place", () => {
  it.each([
    ["Entry Level - Management Consulting - Bristol", "Bristol, England, United Kingdom", "Entry Level - Management Consulting"],
    ["Graduate Analyst (London)", "London", "Graduate Analyst"],
    ["Project Analyst (2027), Jakarta", "Jakarta; Bandung", "Project Analyst (2027)"],
    ["Business Analyst, Indonesia (2027)", "Jakarta", "Business Analyst, Indonesia (2027)"],
    ["Bath Store Analyst", "Bath", "Bath Store Analyst"],
    ["London", "London", "London"],
    ["Analyst - York", null, "Analyst - York"],
  ])("%s", (title, location, plain) => expect(titleWithoutPlace(title, location)).toBe(plain));
});
