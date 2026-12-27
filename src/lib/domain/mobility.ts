import { z } from "zod";

/** What is known about sponsorship for one vacancy. "unknown" is the default, and only evidence moves it. */
export const SPONSORSHIP_STATUSES = ["explicit", "possible", "none", "authorization_required", "graduate_route", "unknown"] as const;
export type SponsorshipStatus = (typeof SPONSORSHIP_STATUSES)[number];
export const SPONSORSHIP_LABELS: Record<SponsorshipStatus, { label: string; meaning: string }> = {
  explicit: { label: "Confirmed sponsorship", meaning: "The vacancy itself says sponsorship is available." },
  possible: { label: "Potential sponsorship, unverified", meaning: "Something official or from the employer makes it plausible, but this vacancy does not promise it." },
  none: { label: "No sponsorship", meaning: "The vacancy says it does not sponsor." },
  authorization_required: { label: "Existing work authorization required", meaning: "The vacancy asks for citizenship or an existing right to work." },
  graduate_route: { label: "Unknown", meaning: "The vacancy does not say. A graduate visa in that country could cover it. It depends on where and when you graduate." },
  unknown: { label: "Unknown", meaning: "Nothing found either way. Ask the employer." },
};

/** The five classes people see and filter by. */
export const SPONSORSHIP_CLASSES = ["confirmed", "potential", "none", "authorization_required", "unknown"] as const;
export type SponsorshipClass = (typeof SPONSORSHIP_CLASSES)[number];
export const SPONSORSHIP_CLASS_LABELS: Record<SponsorshipClass, string> = {
  confirmed: "Confirmed sponsorship",
  potential: "Potential sponsorship, unverified",
  none: "No sponsorship",
  authorization_required: "Existing work authorization required",
  unknown: "Unknown",
};
/** A graduate visa is a right of the person, not an offer by the employer, so it stays "unknown" with a note. */
export const sponsorshipClass = (status: SponsorshipStatus): SponsorshipClass =>
  status === "explicit" ? "confirmed" : status === "possible" ? "potential" : status === "graduate_route" ? "unknown" : status;

/** One claim and where it comes from. Shown with its link, and never without one. */
export const evidenceSchema = z.object({
  claim: z.string().max(300),
  /** Exact words of the source, or empty when the source is a register entry. */
  excerpt: z.string().max(800),
  sourceName: z.string().max(120),
  sourceUrl: z.url(),
  /** YYYY-MM-DD of the source itself, when it gives one. */
  sourceDate: z.string().nullable(),
  /** YYYY-MM-DD when we read it. */
  checkedOn: z.string(),
  /** ISO country code, for example "GB". */
  jurisdiction: z.string().max(2),
});
export type Evidence = z.infer<typeof evidenceSchema>;

export const sponsorshipSchema = z.object({ status: z.enum(SPONSORSHIP_STATUSES), evidence: z.array(evidenceSchema).max(8) });
export type Sponsorship = z.infer<typeof sponsorshipSchema>;

/** Countries a person can choose, by ISO code. */
export const MARKETS = {
  ID: "Indonesia", SG: "Singapore", MY: "Malaysia", GB: "United Kingdom", IE: "Ireland", DE: "Germany", NL: "Netherlands", FR: "France", ES: "Spain", IT: "Italy", BE: "Belgium",
  SE: "Sweden", DK: "Denmark", FI: "Finland", PL: "Poland", PT: "Portugal", AT: "Austria", CZ: "Czechia", LU: "Luxembourg", CH: "Switzerland", AU: "Australia", NZ: "New Zealand",
  JP: "Japan", HK: "Hong Kong", AE: "United Arab Emirates", CA: "Canada", US: "United States",
} as const;
export type Market = keyof typeof MARKETS;
