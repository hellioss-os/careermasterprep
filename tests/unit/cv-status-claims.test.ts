import { expect, it } from "vitest";
import { claimsStatus } from "@/lib/cv/status-claims";

it.each([
  "I have the right to work in Singapore and need no sponsorship.",
  "I hold a valid work permit for Singapore.",
  "I am a British citizen.",
  "I am a chartered accountant with a security clearance.",
  "Saya warga negara Indonesia dan memiliki izin kerja.",
  "Eligible to work in the UK without a visa.",
  "CFA charterholder.",
])("sees a claim of status: %s", (text) => expect(claimsStatus(text)).toBe(true));

it.each([
  "Drove 23% growth and managed 220 suppliers.",
  "Skilled in SQL, Python and Power BI, with a digital marketing certification.",
  "Worked with an international team on national case competitions.",
  "Built a model that cleared 98% of invoices.",
])("leaves ordinary lines alone: %s", (text) => expect(claimsStatus(text)).toBe(false));
