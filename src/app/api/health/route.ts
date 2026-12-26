import { sql } from "drizzle-orm";
import { db } from "@/db";
import { aiStatus } from "@/lib/ai";
import { storageConfigured } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Public. Says which parts are working and nothing else. */
export async function GET() {
  let database = false;
  try {
    await db().execute(sql`select 1`);
    database = true;
  } catch {
    console.error("health: database unreachable");
  }
  let storage = false;
  let ai = "unknown";
  try {
    storage = storageConfigured();
    ai = aiStatus();
  } catch {
    console.error("health: configuration incomplete");
  }
  return Response.json({ database, storage, ai }, { status: database ? 200 : 503, headers: { "cache-control": "no-store" } });
}
