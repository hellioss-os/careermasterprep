import "server-only";
import { and, count, eq, gte } from "drizzle-orm";
import { aiRuns, db } from "@/db";
import { env } from "@/lib/env";
import { createGeminiProvider } from "./gemini";
import { AIError, type AIFailure, type AIProvider } from "./types";

export type * from "./types";

/** "key_only" means a key is set but no model was chosen. */
export function aiStatus(): "ready" | "key_only" | "unconfigured" {
  const { GEMINI_API_KEY, GEMINI_MODEL } = env();
  if (!GEMINI_API_KEY) return "unconfigured";
  return GEMINI_MODEL ? "ready" : "key_only";
}

let provider: AIProvider | undefined;
function getProvider(): AIProvider | null {
  const { GEMINI_API_KEY, GEMINI_MODEL, GEMINI_BASE_URL } = env();
  if (!GEMINI_API_KEY || !GEMINI_MODEL) return null;
  provider ??= createGeminiProvider({ apiKey: GEMINI_API_KEY, model: GEMINI_MODEL, baseUrl: GEMINI_BASE_URL });
  return provider;
}

export type AIResult<T> =
  | { status: "ok"; data: T; model: string }
  | { status: "unconfigured"; message: string }
  | { status: "limited"; message: string }
  | { status: "failed"; reason: AIFailure; message: string };

export const AI_UNCONFIGURED = "AI is not configured yet. Everything else on this page works without it.";

const FAILURE_MESSAGES: Record<AIFailure, string> = {
  timeout: "The AI service took too long. Nothing was changed. Try again in a minute.",
  quota: "The AI quota is used up for now. Nothing was changed. Try again later.",
  invalid_output: "The AI gave an answer that failed our checks, so it was thrown away. Try again.",
  error: "The AI service could not be reached. Nothing was changed. Try again later.",
};

/** The only way to call AI. Applies the daily limit and records the outcome, never the content. */
export async function runAI<T>(userId: string, feature: string, call: (ai: AIProvider) => Promise<T>): Promise<AIResult<T>> {
  const ai = getProvider();
  if (!ai) return { status: "unconfigured", message: AI_UNCONFIGURED };

  // Written before the call and counted after, so calls made at the same moment cannot all slip under the limit.
  const id = crypto.randomUUID();
  await db().insert(aiRuns).values({ id, userId, feature, model: ai.model, outcome: "error", latencyMs: 0 });
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [used] = await db()
    .select({ n: count() })
    .from(aiRuns)
    .where(and(eq(aiRuns.userId, userId), gte(aiRuns.createdAt, since)));
  if ((used?.n ?? 0) > env().AI_DAILY_LIMIT) {
    await db().delete(aiRuns).where(eq(aiRuns.id, id));
    return { status: "limited", message: "You have reached today's AI limit. It resets over the next 24 hours." };
  }

  const started = Date.now();
  let outcome: "ok" | AIFailure = "ok";
  try {
    return { status: "ok", data: await call(ai), model: ai.model };
  } catch (error) {
    outcome = error instanceof AIError ? error.kind : "error";
    return { status: "failed", reason: outcome, message: FAILURE_MESSAGES[outcome] };
  } finally {
    await db()
      .update(aiRuns)
      .set({ outcome, latencyMs: Date.now() - started })
      .where(eq(aiRuns.id, id));
  }
}
