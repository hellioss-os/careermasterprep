import "server-only";
import { UserError } from "@/lib/errors";

/** Saves a public posting as the person's job and returns the job id. Stands in for `savePosting` in `src/server/discovery/core.ts` until that is merged. */
export async function savePosting(userId: string, postingId: string): Promise<string> {
  void [userId, postingId];
  throw new UserError("Jobs from Discover cannot be prepared yet. Save the job first, then prepare it from your jobs.");
}
