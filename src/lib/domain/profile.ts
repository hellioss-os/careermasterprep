import { z } from "zod";

export const LANGUAGE_LEVELS = ["basic", "professional", "fluent", "native"] as const;
export const languageSchema = z.object({
  name: z.string().trim().min(1).max(60),
  level: z.enum(LANGUAGE_LEVELS),
});
export type Language = z.infer<typeof languageSchema>;

/** Declared by the person for one country. The app never infers it from nationality, name or address. */
export const WORK_AUTHORIZATION_LABELS = {
  citizen_or_pr: "Citizen or permanent resident",
  permit_held: "I hold a work permit",
  needs_sponsorship: "I need sponsorship",
} as const;
export const workAuthorizationSchema = z.object({
  country: z.string().trim().min(1).max(60),
  status: z.enum(["citizen_or_pr", "permit_held", "needs_sponsorship"]),
});
export type WorkAuthorization = z.infer<typeof workAuthorizationSchema>;
