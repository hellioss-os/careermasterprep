import { cronAnswer, refuseStranger } from "@/server/cron";
import { logSync } from "@/server/discovery/log";
import { searchWeb } from "@/server/discovery/search/provider";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** One small search that shows whether the key of the search index works. */
const CHECK = 'site:linkedin.com/jobs/view graduate consultant Singapore 2027';

export async function GET(request: Request) {
  const refusal = refuseStranger(request);
  if (refusal) return refusal;
  const started = Date.now();
  const answer = await searchWeb(CHECK, { limit: 5 });
  await logSync({ adapter: "search", board: CHECK, ok: answer.ok, problem: answer.ok ? null : answer.problem, listed: answer.ok ? answer.results.length : 0, tookMs: Date.now() - started });
  return cronAnswer(answer.ok ? { ok: true, found: answer.results.length, titles: answer.results.map((r) => r.title), creditsUsed: answer.creditsUsed } : answer);
}
