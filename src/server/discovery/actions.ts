"use server";
import { revalidatePath } from "next/cache";
import { userAction } from "@/lib/action";
import { widerSchema } from "@/lib/discovery/schema";
import { searchFor } from "./search/run";

/** Searches job boards for the person's own words now, a few times a day. */
export const searchWider = userAction(widerSchema, async function searchWider(input, user) {
  const result = await searchFor(user, input);
  if (result.status === "done" && result.added) revalidatePath("/jobs/discover");
  return result;
});
