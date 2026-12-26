import { createHash, timingSafeEqual } from "node:crypto";
import { refreshSources } from "@/server/discovery/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
/** Leaves time to finish the last write before the host stops the function. */
const BUDGET_MS = 240_000;

const digest = (s: string) => createHash("sha256").update(s).digest();
const answer = (body: object, status: number) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Called once a day by the host's scheduler, which sends the secret. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return answer({ error: "Scheduled refresh is not set up." }, 503);
  // Digests have one length, so the comparison takes the same time whatever was sent.
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) return answer({ error: "Not allowed." }, 401);
  const { boards, waiting, registerDate } = await refreshSources({ until: Date.now() + BUDGET_MS });
  const total = (key: "stored" | "closed") => boards.reduce((n, b) => n + b[key], 0);
  return answer({ read: boards.length, waiting, stored: total("stored"), closed: total("closed"), registerDate, failed: boards.filter((b) => !b.ok).map((b) => ({ source: `${b.adapter}/${b.board}`, problem: b.problem })) }, 200);
}
