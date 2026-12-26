import { describe, expect, it } from "vitest";
import { countriesFromText, countriesOf, inCountry, toCountryCode } from "@/lib/discovery/countries";

describe("countries in location text", () => {
  it.each([
    ["London", ["GB"]],
    ["London, England, United Kingdom", ["GB"]],
    ["Edinburgh, United Kingdom; London, United Kingdom", ["GB"]],
    ["London, Ontario", ["CA"]],
    ["Dublin, OH", ["US"]],
    ["Dublin", ["IE"]],
    ["Dublin or Germany (Berlin or Remote)", ["IE", "DE"]],
    ["Belfast, Northern Ireland", ["GB"]],
    ["Paris, Texas", ["US"]],
    ["Melbourne, FL", ["US"]],
    ["Sydney, New South Wales, Australia", ["AU"]],
    ["Sydney, New South Wales", ["AU"]],
    ["Central Jakarta", ["ID"]],
    ["Jakarta Selatan, Indonesia", ["ID"]],
    ["Wilmington, DE", ["US"]],
    ["Berlin, DE", ["DE"]],
    ["NL - Amsterdam", ["NL"]],
    ["UK - London", ["GB"]],
    ["Boise, ID", ["US"]],
    ["Singapore-Regional", ["SG"]],
    ["Germany Remote", ["DE"]],
    ["Remote (UK)", ["GB"]],
    ["Hong Kong; Shanghai; Singapore", ["HK", "SG"]],
    ["London, Milan", ["GB", "IT"]],
    ["9th arrondissement of Paris, 75009, Paris, France", ["FR"]],
    ["Bengaluru, India", ["IN"]],
    ["Remote US", ["US"]],
    ["Join us remotely", []],
    ["Atlanta, Georgia", ["US"]],
    ["New England", []],
    ["Belgrade, Serbia", ["RS"]],
    ["Hybrid", []],
    ["EMEA", []],
    ["", []],
  ])("%s", (text, expected) => expect(countriesFromText(text)).toEqual(expected));

  it("prefers the feed's own country field", () => {
    expect(countriesOf([{ text: "Springfield", country: "gb" }, { text: "Berlin", country: null }])).toEqual(["GB", "DE"]);
    expect(countriesOf([{ text: "Lisbon", country: "" }])).toEqual(["PT"]);
  });
  it("reads names and codes", () => {
    expect([toCountryCode("United Kingdom"), toCountryCode("UK"), toCountryCode("id"), toCountryCode("nowhere"), toCountryCode(null)]).toEqual(["GB", "GB", "ID", null, null]);
    expect(inCountry("GB")).toBe("the United Kingdom");
  });
});
