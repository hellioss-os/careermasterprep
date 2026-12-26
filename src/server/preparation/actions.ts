"use server";
import { revalidatePath } from "next/cache";
import { userAction } from "@/lib/action";
import type { CurrentUser } from "@/lib/auth/user";
import * as core from "./core";
import { approveAllSchema, batchIdSchema, letterSchema, preparationIdSchema, selectionSchema, sentSchema } from "./schemas";
import * as work from "./work";

const preparer = (user: CurrentUser) => ({ id: user.id, timeZone: user.profile.timeZone });

function refresh() {
  revalidatePath("/prepare", "layout");
  revalidatePath("/applications", "layout");
  revalidatePath("/jobs", "layout");
  revalidatePath("/dashboard");
}

export const prepareSelection = userAction(selectionSchema, async function prepareSelection(input, user) {
  const batchId = await core.createBatch(user, input);
  refresh();
  return { batchId };
});

export const prepareNext = userAction(batchIdSchema, async function prepareNext({ batchId }, user) {
  const result = await work.prepareNext(user, batchId);
  refresh();
  return result;
});

export const stopBatch = userAction(batchIdSchema, async function stopBatch({ batchId }, user) {
  await core.stopBatch(user.id, batchId);
  refresh();
});

export const approvePreparation = userAction(preparationIdSchema, async function approvePreparation({ id }, user) {
  await core.approve(preparer(user), id);
  refresh();
});

export const approveAllReady = userAction(approveAllSchema, async function approveAllReady({ batchId, ids }, user) {
  const result = await core.approveAll(preparer(user), batchId, ids);
  refresh();
  return result;
});

export const reopenPreparation = userAction(preparationIdSchema, async function reopenPreparation({ id }, user) {
  await core.reopen(preparer(user), id);
  refresh();
});

export const removePreparation = userAction(preparationIdSchema, async function removePreparation({ id }, user) {
  await core.remove(user.id, id);
  refresh();
});

export const retryPreparation = userAction(preparationIdSchema, async function retryPreparation({ id }, user) {
  await core.retry(user.id, id);
  refresh();
});

export const prepareAnyway = userAction(preparationIdSchema, async function prepareAnyway({ id }, user) {
  await core.prepareAnyway(user.id, id);
  refresh();
});

export const saveLetter = userAction(letterSchema, async function saveLetter(input, user) {
  await core.saveLetter(user.id, input);
  refresh();
});

export const markSent = userAction(sentSchema, async function markSent(input, user) {
  await core.markSent(preparer(user), input);
  refresh();
});
