import "server-only";
import { z } from "zod";

const optional = z
  .string()
  .optional()
  .transform((v) => (v?.trim() ? v.trim() : undefined));

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  NEON_AUTH_BASE_URL: z.url(),
  NEON_AUTH_COOKIE_SECRET: z.string().min(32),
  STORAGE_ENDPOINT: optional,
  STORAGE_REGION: optional,
  STORAGE_BUCKET: optional,
  STORAGE_ACCESS_KEY_ID: optional,
  STORAGE_SECRET_ACCESS_KEY: optional,
  GEMINI_API_KEY: optional,
  /** Search index used to find vacancies on job boards that do not let apps read them. */
  FIRECRAWL_API_KEY: optional,
  /** Only tests set this. */
  FIRECRAWL_BASE_URL: optional,
  GEMINI_MODEL: optional,
  /** Tests point this at a local stand-in. Leave unset in real use. */
  GEMINI_BASE_URL: optional,
  AI_DAILY_LIMIT: z.coerce.number().int().min(1).max(1000).catch(50),
  SEARCH_DAILY_LIMIT: z.coerce.number().int().min(1).max(500).catch(20),
});

let cached: z.infer<typeof schema> | undefined;

/** Read on first use, not at import, so a build needs no secrets. Errors name variables, never values. */
export function env() {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((i) => String(i.path[0])))].join(", ");
    throw new Error(`Missing or invalid environment variables: ${names}. See .env.example.`);
  }
  cached = parsed.data;
  return cached;
}
