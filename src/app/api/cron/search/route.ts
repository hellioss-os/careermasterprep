import { cronAnswer, refuseStranger } from "@/server/cron";
import { claimSearch, finishSearch } from "@/server/discovery/search/budget";
import { searchReady, searchWeb } from "@/server/discovery/search/provider";
import { searchToday } from "@/server/discovery/search/run";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
/** Leaves time to finish the last write before the host stops the function. */
const BUDGET_MS = 240_000;

/** One small search that shows whether the key of the search index works. */
const CHECK = "site:linkedin.com/jobs/view graduate consultant Singapore 2027";

async function check() {
  if (!searchReady()) return cronAnswer({ ok: false, reason: "not_set_up", problem: "The search index has no key yet." });
  const line = await claimSearch(CHECK);
  if (!line) return cronAnswer({ ok: false, reason: "limit", problem: "The searches of the day are used up." });
  const started = Date.now();
  const answer = await searchWeb(CHECK, { limit: 5 });
  await finishSearch(line, { ok: answer.ok, problem: answer.ok ? null : answer.problem, listed: answer.ok ? answer.results.length : 0, stored: 0, closed: 0, tookMs: Date.now() - started });
  return cronAnswer(answer.ok ? { ok: true, found: answer.results.length, titles: answer.results.map((r) => r.title), creditsUsed: answer.creditsUsed } : answer);
}

/** Called once a day by the host's scheduler, which sends the secret. With ?check=1 it only tests the key. */
export async function GET(request: Request) {
  const refusal = refuseStranger(request);
  if (refusal) return refusal;
  if (new URL(request.url).searchParams.get("check") === "1") return check();
  return cronAnswer(await searchToday({ until: Date.now() + BUDGET_MS }));
}
