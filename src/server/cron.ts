import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();
export const cronAnswer = (body: object, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** Null when the host's scheduler is calling. Otherwise the refusal to send back. */
export function refuseStranger(request: Request): Response | null {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return cronAnswer({ error: "Scheduled refresh is not set up." }, 503);
  // Digests have one length, so the comparison takes the same time whatever was sent.
  return timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`)) ? null : cronAnswer({ error: "Not allowed." }, 401);
}
