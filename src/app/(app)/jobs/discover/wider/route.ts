import { z } from "zod";
import { getUser } from "@/lib/auth/user";
import { MARKETS } from "@/lib/domain/mobility";
import { searchWider } from "../source";

export const maxDuration = 60;

const input = z.object({ role: z.string().trim().min(2).max(100), country: z.string().refine((c) => Object.hasOwn(MARKETS, c)).nullable() });

/** A search takes a while, and server actions run one after another. As a request of its own it does not hold up Save or Dismiss. */
export async function POST(request: Request) {
  if (!(await getUser())) return Response.json({ ok: false, error: "Sign in again to search." }, { status: 401 });
  // Every search costs, so another site may not start one. Browsers always send this header.
  if (!["same-origin", null].includes(request.headers.get("sec-fetch-site"))) return Response.json({ ok: false, error: "This request came from another site." }, { status: 403 });
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false, error: "Type the role to search for first." }, { status: 400 });
  return Response.json(await searchWider(parsed.data));
}
