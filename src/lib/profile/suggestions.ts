import type { Profile } from "@/db/schema";
import { MARKETS, type Market } from "@/lib/domain/mobility";
import type { Language, WorkAuthorization } from "@/lib/domain/profile";

/** The part of the preferences form that the starting suggestions can fill, as the form holds it. */
export type Suggestible = {
  nationality: string;
  targetRoles: string;
  targetCountries: Market[];
  experienceYears: string;
  languages: Language[];
  workAuthorizations: WorkAuthorization[];
};

/** Most rows the form can save for languages and for right to work. */
export const MAX_ROWS = 10;
const ROLES = "Consulting analyst, Strategy analyst, Business analyst, Operations analyst, Commercial analyst, Finance analyst";
const COUNTRIES: Market[] = ["ID", "SG", "GB", "IE", "DE", "NL", "AU"];

const same = (a: string, b: string) => a.trim().toLowerCase() === b.toLowerCase();

/** Starting answers for someone who asked for them. It fills gaps and never replaces an answer. */
export function suggestForIndonesia(now: Suggestible): Suggestible {
  const targetCountries = now.targetCountries.length ? now.targetCountries : COUNTRIES;
  const wanted: WorkAuthorization[] = [
    { country: MARKETS.ID, status: "citizen_or_pr" },
    ...targetCountries.filter((code) => code !== "ID").map((code) => ({ country: MARKETS[code], status: "needs_sponsorship" as const })),
  ];
  const permits = now.workAuthorizations.filter((w) => w.country.trim());
  const languages = now.languages.filter((l) => l.name.trim());
  return {
    nationality: now.nationality || "ID",
    targetRoles: now.targetRoles.trim() ? now.targetRoles : ROLES,
    targetCountries,
    experienceYears: now.experienceYears || "0",
    languages: languages.length >= MAX_ROWS || languages.some((l) => /indonesia/i.test(l.name)) ? languages : [...languages, { name: "Bahasa Indonesia", level: "native" }],
    workAuthorizations: [...permits, ...wanted.filter((w) => !permits.some((p) => same(p.country, w.country)))].slice(0, MAX_ROWS),
  };
}

/** The answers the list of vacancies sorts by and does not have yet, in the words the form uses. */
export function missingForDiscovery(profile: Pick<Profile, "targetRoles" | "targetCountries" | "nationality" | "experienceYears" | "workAuthorizations" | "languages">): string[] {
  return [
    !profile.targetRoles.length && "roles",
    !profile.targetCountries.length && "target countries",
    !profile.nationality && "nationality",
    profile.experienceYears === null && "years of experience",
    !profile.workAuthorizations.length && "right to work",
    !profile.languages.some((l) => /english|inggris/i.test(l.name)) && "level of English",
  ].filter((name) => name !== false);
}
