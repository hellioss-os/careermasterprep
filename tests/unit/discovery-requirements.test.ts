import { describe, expect, it } from "vitest";
import { findRequirements } from "@/lib/jobs/requirements";

describe("years of experience in real wording", () => {
  it.each([
    ["5+ years of sales experience, preferably selling a complex product, with a track record of top performance.", 5, false],
    ["Four to eight years of experience, ideally a mix of consulting and industry.", 4, false],
    ["Preferably 4 years of relevant professional experience in climate finance.", 4, true],
    ["2 years of experience in retail is a plus", 2, true],
    ["3 years of experience, preferred", 3, true],
    ["Ideally, 2 years of experience in audit", 2, true],
  ])("%s", (text, years, preferred) => expect(findRequirements(text).minYears).toMatchObject({ years, preferred }));
});

describe("citizenship and work rights in real wording", () => {
  it.each([
    "Flexibility to travel and work nationally when required.",
    "Further opportunities are available to travel both nationally and internationally to service clients.",
    "Maintains a database so that subcontractor funding is aligned with work authorization and expenditures.",
  ])("finds none in: %s", (text) => expect(findRequirements(text).workAuthorization).toBeNull());
  it.each([
    ["This role is open only to UAE Nationals", "citizens"],
    ["You must be a sole UK National who can hold a security clearance.", "citizens"],
    ["Work authorization in Japan is required.", "right_to_work"],
    ["Legally authorized to work in Japan", "right_to_work"],
    ["Valid work authorization", "right_to_work"],
  ])("%s", (text, rule) => expect(findRequirements(text).workAuthorization).toMatchObject({ rule }));
});

it("takes a level given for some speakers as part of the same choice", () => {
  const { languages } = findRequirements("Business fluency in English and either Bahasa, Thai, Japanese, or Korean (written and oral, and for Japanese speakers N1).");
  expect(languages.map((l) => l.anyOf)).toEqual([["English"], ["Indonesian", "Thai", "Japanese", "Korean"]]);
});
