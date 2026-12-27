import "server-only";
import type { ActionResult } from "@/lib/action";

/** The one place that decides where the screen gets its vacancies and its actions. */
export { nextRefreshAt, PAGE_SIZE } from "@/lib/discovery/page";
export { createTailoredCv } from "@/server/cv/tailor";
export { dismissPosting, savePosting } from "@/server/discovery/core";
export { listRecommendations } from "@/server/discovery/queries";
export { requestRefresh } from "@/server/discovery/refresh";
export { prepareSelection } from "@/server/preparation/actions";
export { undoDismissPosting } from "./undo";

/** `found` counts what the search index named, `added` what was new to the app. */
export type WiderResult = { status: "done"; found: number; added: number } | { status: "unconfigured" | "limited" | "failed"; message: string };

/** Stands in until `searchWider` of `@/server/discovery/actions` is there. It searches nothing and says so. */
export async function searchWider(_: { role: string; country: string | null }): Promise<ActionResult<WiderResult>> {
  return { ok: true, data: { status: "unconfigured", message: "Searching wider is not connected on this site yet, so nothing was searched." } };
}
