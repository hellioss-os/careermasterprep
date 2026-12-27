import "server-only";

/** What the search layer shares with the layers that read employers' feeds and sites. */
export { storeRows, type PostingRow as Row } from "../refresh";
export { isAllowed } from "../robots";
export { readJobPage, type JobPage } from "@/lib/discovery/job-page";
