import { cronAnswer, refuseStranger } from "@/server/cron";
import { refreshSources } from "@/server/discovery/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
/** Leaves time to finish the last write before the host stops the function. */
const BUDGET_MS = 240_000;

/** Called once a day by the host's scheduler, which sends the secret. */
export async function GET(request: Request) {
  const refusal = refuseStranger(request);
  if (refusal) return refusal;
  const { boards, waiting, registerDate } = await refreshSources({ until: Date.now() + BUDGET_MS });
  const total = (key: "stored" | "closed") => boards.reduce((n, b) => n + b[key], 0);
  return cronAnswer({ read: boards.length, waiting, stored: total("stored"), closed: total("closed"), registerDate, failed: boards.filter((b) => !b.ok).map((b) => ({ source: `${b.adapter}/${b.board}`, problem: b.problem })) }, 200);
}
