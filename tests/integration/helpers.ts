import { eq } from "drizzle-orm";
import { describe } from "vitest";
import { db, profiles } from "@/db";

export const describeDb = process.env.DATABASE_URL ? describe : describe.skip;

/** A throwaway owner. `cleanup` deletes everything it created, through the same cascade the app relies on. */
export async function createTestUser() {
  const id = crypto.randomUUID();
  await db().insert(profiles).values({ userId: id, fullName: "Test Person" });
  return { id, timeZone: "Asia/Jakarta", cleanup: () => db().delete(profiles).where(eq(profiles.userId, id)) };
}
