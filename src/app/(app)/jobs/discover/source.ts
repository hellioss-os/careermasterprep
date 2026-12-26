import "server-only";

/*
 * The one place that decides where vacancies come from. Until the real modules are merged this is the
 * development stand-in, which answers "nothing read yet" in production. To switch, replace the export with:
 *
 *   export { listRecommendations } from "@/server/discovery/queries";
 *   export { dismissPosting, savePosting } from "@/server/discovery/core";
 *   export { prepareSelection } from "@/server/preparation/actions";
 *   export { undoDismissPosting } from "./undo";
 *   export { nextRefreshAt, PAGE_SIZE, requestRefresh } from "@/server/discovery/…";
 */
export * from "./fixture";
