"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userAction } from "@/lib/action";
import { postingIdSchema } from "@/lib/discovery/schema";
import * as core from "./core";
import * as refresh from "./refresh";

export const savePosting = userAction(postingIdSchema, async function savePosting({ postingId }, user) {
  const id = await core.savePosting(user.id, postingId);
  revalidatePath("/jobs", "layout");
  return { id };
});

export const dismissPosting = userAction(postingIdSchema, async function dismissPosting({ postingId }, user) {
  await core.dismissPosting(user.id, postingId);
  revalidatePath("/jobs/discover");
  return null;
});

/** Refuses with a plain message when any source was read in the last ten minutes. */
export const requestRefresh = userAction(z.void(), async function requestRefresh(_, user) {
  const result = await refresh.requestRefresh(user);
  revalidatePath("/jobs/discover");
  return result;
});
