import type { PreparationStatus } from "@/lib/domain/preparation";
import { STAGE_LABELS, type Stage } from "@/lib/domain/stages";
import { isSent } from "@/lib/tracker/stages";
import { plural } from "@/lib/utils";
import { hasGap } from "./letter";

export type Reviewed = {
  status: PreparationStatus;
  stage: Stage | null;
  hasCv: boolean;
  /** Lines of the CV that no confirmed fact supports. */
  cvBlocks: number;
  coverLetter: string | null;
  failedGates: number;
  /** The person read the failed checks and chose to go on. */
  anyway: boolean;
};

/** Set by the person in the tracker, past the point where preparing makes sense. */
export const movedOn = (r: Pick<Reviewed, "status" | "stage">) => r.status !== "submitted" && r.stage !== null && isSent(r.stage);

/** Why a preparation cannot be approved yet, in plain sentences. Empty when it can. */
export function approvalBlocks(r: Reviewed): string[] {
  if (movedOn(r)) return [`The application is already at ${STAGE_LABELS[r.stage!]}.`];
  const blocks: string[] = [];
  if (r.failedGates && !r.anyway) blocks.push("The posting rules you out as stated. Choose “Prepare anyway” to go on.");
  else if (!r.hasCv) blocks.push("There is no CV. It was not made, or has been deleted.");
  if (r.hasCv && r.stage === null) blocks.push("The application was deleted.");
  if (r.cvBlocks) blocks.push(`${plural(r.cvBlocks, "line")} of the CV ${r.cvBlocks === 1 ? "needs" : "need"} a confirmed fact.`);
  if (r.coverLetter !== null && hasGap(r.coverLetter)) blocks.push("The cover letter still needs your own reason for applying.");
  return blocks;
}

export const canApprove = (r: Reviewed) => r.status === "needs_review" && approvalBlocks(r).length === 0;
