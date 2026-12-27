import { cronAnswer, refuseStranger } from "@/server/cron";
import { refreshCareers } from "@/server/discovery/careers";
import { consolidate } from "@/server/discovery/consolidate";
import { fillExcerpts } from "@/server/discovery/core";
import { refreshSources } from "@/server/discovery/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
/** Leaves time to finish the last write before the host stops the function. */
const BUDGET_MS = 240_000;

/**
 * Called once a day for each layer by the host's scheduler, which sends the secret. `?layer=feeds` (the default) reads the
 * systems with a feed, `?layer=careers` employers' own sites. Each has its own call, because the host limits how long one may take.
 */
export async function GET(request: Request) {
  const refusal = refuseStranger(request);
  if (refusal) return refusal;
  const layer = new URL(request.url).searchParams.get("layer") ?? "feeds";
  const until = Date.now() + BUDGET_MS;
  if (layer === "feeds") {
    const { boards, waiting, registerDate } = await refreshSources({ until });
    await consolidate();
    await fillExcerpts();
    const total = (key: "stored" | "closed") => boards.reduce((n, b) => n + b[key], 0);
    return cronAnswer({ read: boards.length, waiting, stored: total("stored"), closed: total("closed"), registerDate, failed: boards.filter((b) => !b.ok).map((b) => ({ source: `${b.adapter}/${b.board}`, problem: b.problem })) }, 200);
  }
  if (layer === "careers") {
    const { sites, waiting } = await refreshCareers({ until });
    await consolidate();
    await fillExcerpts();
    const total = (key: "listed" | "read" | "stored" | "closed" | "left") => sites.reduce((n, s) => n + s[key], 0);
    return cronAnswer({
      read: sites.length,
      waiting,
      listed: total("listed"),
      pagesRead: total("read"),
      pagesLeft: total("left"),
      stored: total("stored"),
      closed: total("closed"),
      failed: sites.filter((s) => !s.ok).map((s) => ({ source: `careers/${s.board}`, problem: s.problem })),
    }, 200);
  }
  return cronAnswer({ problem: "The layer is not one of feeds and careers." }, 400);
}
