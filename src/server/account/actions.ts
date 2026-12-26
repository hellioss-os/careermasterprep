"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userAction } from "@/lib/action";
import { UserError } from "@/lib/errors";
import { removeAccount } from "./remove";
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

export const deleteAccount = userAction(z.object({ email: z.string().trim() }), async function deleteAccount({ email }, user) {
  if (email.toLowerCase() !== user.email.toLowerCase()) throw new UserError("Type the email address of this account to confirm.");
  await removeAccount(user.id);
  return null;
});
