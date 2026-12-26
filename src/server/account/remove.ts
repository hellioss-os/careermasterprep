import "server-only";
import { eq, sql } from "drizzle-orm";
import { db, profiles } from "@/db";
import { UserError } from "@/lib/errors";
import { deleteAllObjects, storageConfigured } from "@/lib/storage";

/** Files first: if one cannot be removed, nothing else is, and the person can try again. */
export async function removeAccount(userId: string) {
  try {
    if (storageConfigured()) await deleteAllObjects(userId);
  } catch {
    throw new UserError("Your files could not be deleted, so the account was kept. Try again in a few minutes.");
  }
  await db().batch([
    db().delete(profiles).where(eq(profiles.userId, userId)),
    // The managed auth service keeps its users in this schema. Sessions and passwords go with the user.
    db().execute(sql`delete from neon_auth."user" where id = ${userId}`),
  ]);
  // An upload from another device may have landed in between. Its row could not be saved, but its file could.
  if (storageConfigured()) await deleteAllObjects(userId).catch(() => console.error("files left after account deletion"));
}
