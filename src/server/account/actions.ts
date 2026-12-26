"use server";
import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, documents, profiles } from "@/db";
import { userAction } from "@/lib/action";
import { UserError } from "@/lib/errors";
import { deleteObject } from "@/lib/storage";
import { loadSampleData, removeSampleData } from "./sample";

export const addSampleData = userAction(z.null(), async function addSampleData(_input, user) {
  await loadSampleData({ id: user.id, timeZone: user.profile.timeZone });
  revalidatePath("/", "layout");
  return null;
});

export const clearSampleData = userAction(z.null(), async function clearSampleData(_input, user) {
  await removeSampleData(user.id);
  revalidatePath("/", "layout");
  return null;
});

/** Files first: if one cannot be removed, nothing else is, and the person can try again. */
export const deleteAccount = userAction(z.object({ email: z.string().trim() }), async function deleteAccount({ email }, user) {
  if (email.toLowerCase() !== user.email.toLowerCase()) throw new UserError("Type the email address of this account to confirm.");
  const files = await db().select({ key: documents.storageKey }).from(documents).where(eq(documents.userId, user.id));
  try {
    await Promise.all(files.map(({ key }) => deleteObject(key)));
  } catch {
    throw new UserError("Your files could not be deleted, so the account was kept. Try again in a few minutes.");
  }
  await db().batch([
    db().delete(profiles).where(eq(profiles.userId, user.id)),
    // The managed auth service keeps its users in this schema. Sessions and passwords go with the user.
    db().execute(sql`delete from neon_auth."user" where id = ${user.id}`),
  ]);
  return null;
});
