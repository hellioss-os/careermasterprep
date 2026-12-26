import { z } from "zod";
import { MARKETS, type Market } from "@/lib/domain/mobility";
import { languageSchema, workAuthorizationSchema } from "@/lib/domain/profile";
import { isCountryCode } from "./countries";

/** "Analyst, Strategy intern" becomes ["Analyst", "Strategy intern"], without blanks or repeats. */
export function splitList(text: string): string[] {
  const seen = new Set<string>();
  return text
    .split(/[,;\n]/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part && !seen.has(part.toLowerCase()) && seen.add(part.toLowerCase()));
}

const list = z
  .string()
  .max(600)
  .transform(splitList)
  .pipe(z.array(z.string().max(80, "Keep each one under 80 characters.")).max(12, "List at most 12."));

const isTimeZone = (zone: string) => {
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

export const preferencesSchema = z.object({
  fullName: z.string().trim().max(120),
  headline: z.string().trim().max(160),
  targetRoles: list,
  targetLocations: list,
  targetIndustries: list,
  graduationMonth: z
    .string()
    .regex(/^$|^\d{4}-(0[1-9]|1[0-2])$/, "Use a month and year, such as 2027-08.")
    .transform((v) => v || null),
  languages: z.array(languageSchema).max(10),
  workAuthorizations: z.array(workAuthorizationSchema).max(10),
  nationality: z
    .string()
    .refine((v) => v === "" || isCountryCode(v), "Choose a country from the list.")
    .transform((v) => v || null),
  targetCountries: z.array(z.enum(Object.keys(MARKETS) as [Market, ...Market[]])).transform((codes) => [...new Set(codes)]),
  experienceYears: z
    .string()
    .trim()
    .regex(/^$|^([0-9]|[1-5][0-9])$/, "Enter full years as a number from 0 to 59.")
    .transform((v) => (v ? Number(v) : null)),
  salaryPreference: z.string().trim().max(120),
  timeZone: z.string().refine(isTimeZone, "Choose a time zone from the list."),
});
export type PreferencesInput = z.input<typeof preferencesSchema>;

export const FACT_KINDS = {
  experience: { label: "Work experience", title: "Role", organization: "Employer" },
  leadership: { label: "Leadership and activities", title: "Role", organization: "Organisation" },
  project: { label: "Projects and competitions", title: "Project", organization: "Client, course or host" },
  education: { label: "Education", title: "Degree and field", organization: "School" },
  award: { label: "Awards", title: "Award", organization: "Given by" },
  certification: { label: "Certificates", title: "Certificate", organization: "Issued by" },
  skill: { label: "Skills", title: "Skill", organization: "" },
} as const;
export type FactKind = keyof typeof FACT_KINDS;

export const factSchema = z.object({
  id: z.uuid().optional(),
  kind: z.enum(Object.keys(FACT_KINDS) as [FactKind, ...FactKind[]]),
  title: z.string().trim().min(1, "Give it a name.").max(200),
  organization: z.string().trim().max(200),
  startDate: z.string().trim().max(40),
  endDate: z.string().trim().max(40),
  detail: z.string().trim().max(3000),
});
export type FactFormInput = z.input<typeof factSchema>;
