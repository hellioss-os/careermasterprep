import "server-only";
import { lt } from "drizzle-orm";
import { db, syncLog } from "@/db";

const KEPT_DAYS = 30;

/** One line for every reading of a source, so that a failure can be traced later. */
export async function logSync(entry: Omit<typeof syncLog.$inferInsert, "id" | "createdAt">): Promise<void> {
  await db().batch([
    db()
      .insert(syncLog)
      .values({ ...entry, board: entry.board.slice(0, 300) }),
    db()
      .delete(syncLog)
      .where(lt(syncLog.createdAt, new Date(Date.now() - KEPT_DAYS * 86_400_000))),
  ]);
}
