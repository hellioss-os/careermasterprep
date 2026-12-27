import { z } from "zod";
import { MARKETS } from "@/lib/domain/mobility";

export const postingIdSchema = z.object({ postingId: z.uuid() });

export const widerSchema = z.object({
  role: z.string().trim().min(2, "Type the role to search for.").max(100, "Keep the role under 100 characters."),
  country: z
    .string()
    .refine((c) => Object.hasOwn(MARKETS, c), "Choose a country from the list.")
    .nullable(),
});
