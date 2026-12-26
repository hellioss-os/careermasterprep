"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userAction } from "@/lib/action";
import type { CvTemplate } from "@/lib/domain/preparation";
import { dismissPosting, prepareSelection, requestRefresh, savePosting, undoDismissPosting } from "./source";

const posting = z.object({ id: z.uuid() });

/*
 * Saving and dismissing do not call revalidatePath. That would load the list again and take away the row with its
 * Undo while the person is still on it. Every other screen reads these records afresh when it opens.
 */
export const saveRole = userAction(posting, async function saveRole({ id }, user) {
  return savePosting(user.id, id);
});

export const dismissRole = userAction(posting, async function dismissRole({ id }, user) {
  await dismissPosting(user.id, id);
  return null;
});

export const undoDismissRole = userAction(posting, async function undoDismissRole({ id }, user) {
  await undoDismissPosting(user.id, id);
  return null;
});

export const checkForNewRoles = userAction(z.null(), async function checkForNewRoles(_, user) {
  await requestRefresh(user);
  revalidatePath("/jobs/discover");
  return null;
});

/** Passed on as it is: prepareSelection checks the user, the input and who owns each job. */
export async function prepareSelected(input: { postingIds: string[]; jobIds: string[]; template: CvTemplate; withCoverLetter: boolean }) {
  return prepareSelection(input);
}
