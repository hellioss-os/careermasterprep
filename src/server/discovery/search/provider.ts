import "server-only";
import { z } from "zod";
import type { Within } from "@/lib/discovery/plan";
import { env } from "@/lib/env";

/** What a search index says about one page. Nothing here comes from the page itself. */
export type SearchResult = { url: string; title: string; excerpt: string };
export type SearchAnswer =
  | { ok: true; results: SearchResult[]; creditsUsed: number | null }
  | { ok: false; reason: "not_set_up" | "bad_key" | "no_credits" | "slow_down" | "unavailable"; /** Plain words for people. */ problem: string };

const BASE = "https://api.firecrawl.dev";
const AGES: Record<Within, string> = { month: "qdr:m", quarter: "qdr:m3" };
const TIMEOUT_MS = 30_000;
const MAX_BYTES = 2_000_000;
const REFUSED = {
  401: ["bad_key", "The search index did not accept the key. Check FIRECRAWL_API_KEY."],
  402: ["no_credits", "The search index has no credits left. They come back with the next period, or with a larger plan."],
  403: ["bad_key", "The search index did not accept the key. Check FIRECRAWL_API_KEY."],
  429: ["slow_down", "The search index asked us to slow down. The next run tries again."],
} as const;
const UNAVAILABLE = { ok: false, reason: "unavailable", problem: "The search index could not be reached. The next run tries again." } as const;

const answerSchema = z.object({
  success: z.literal(true),
  data: z.object({ web: z.array(z.unknown()).default([]) }),
  creditsUsed: z.number().optional(),
});
const resultSchema = z.object({ url: z.url({ protocol: /^https?$/ }).max(2000), title: z.string().max(1000).default(""), description: z.string().max(5000).default("") });

export const searchReady = () => Boolean(env().FIRECRAWL_API_KEY);

/** Asks the search index for results only, never for the contents of the pages it finds. */
export async function searchWeb(query: string, { limit = 10, within = null }: { limit?: number; /** Only pages the index found or saw changed in this time. */ within?: Within | null } = {}): Promise<SearchAnswer> {
  const { FIRECRAWL_API_KEY: key, FIRECRAWL_BASE_URL: base = BASE } = env();
  if (!key) return { ok: false, reason: "not_set_up", problem: "The search index has no key yet." };
  try {
    const response = await fetch(new URL("/v2/search", base), {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ query: query.slice(0, 500), limit, sources: ["web"], lane: "instant", ...(within && { tbs: AGES[within] }) }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      const known = REFUSED[response.status as keyof typeof REFUSED];
      return known ? { ok: false, reason: known[0], problem: known[1] } : UNAVAILABLE;
    }
    const text = await response.text();
    const answer = text.length <= MAX_BYTES ? answerSchema.safeParse(JSON.parse(text)) : null;
    if (!answer?.success) return { ok: false, reason: "unavailable", problem: "The search index answered in a form we do not know." };
    const results = answer.data.data.web.flatMap((item): SearchResult[] => {
      const r = resultSchema.safeParse(item);
      return r.success ? [{ url: r.data.url, title: r.data.title.trim(), excerpt: r.data.description.trim() }] : [];
    });
    return { ok: true, results, creditsUsed: answer.data.creditsUsed ?? null };
  } catch (error) {
    // Names only. The address and headers of the request stay out of the log.
    console.error("search index failed", error instanceof Error ? error.name : "unknown");
    return UNAVAILABLE;
  }
}
