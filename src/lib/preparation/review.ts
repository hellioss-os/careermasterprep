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
  /** The employer has stopped listing the vacancy it was saved from. */
  closedAt: Date | null;
  /** When the person last read what speaks against it and chose to go on. */
  anywayAt: Date | null;
};

/** Set by the person in the tracker, past the point where preparing makes sense. */
export const movedOn = (r: Pick<Reviewed, "status" | "stage">) => r.status !== "submitted" && r.stage !== null && isSent(r.stage);

/** What speaks against preparing it until the person says otherwise. An earlier yes does not cover a vacancy taken down later. */
export function against(r: Pick<Reviewed, "failedGates" | "closedAt" | "anywayAt">): "closed" | "gates" | null {
  if (r.closedAt && !(r.anywayAt && r.anywayAt >= r.closedAt)) return "closed";
  return r.failedGates && !r.anywayAt ? "gates" : null;
}

/** Why a preparation cannot be approved yet, in plain sentences. Empty when it can. */
export function approvalBlocks(r: Reviewed): string[] {
  if (movedOn(r)) return [`The application is already at ${STAGE_LABELS[r.stage!]}.`];
  const blocks: string[] = [];
  const why = against(r);
  if (why) blocks.push(`${why === "closed" ? "The employer took this vacancy down." : "The posting rules you out as stated."} Choose “Prepare anyway” to go on.`);
  else if (!r.hasCv) blocks.push("There is no CV. It was not made, or has been deleted.");
  if (r.hasCv && r.stage === null) blocks.push("The application was deleted.");
  if (r.cvBlocks) blocks.push(`${plural(r.cvBlocks, "line")} of the CV ${r.cvBlocks === 1 ? "needs" : "need"} a confirmed fact.`);
  if (r.coverLetter !== null && hasGap(r.coverLetter)) blocks.push("The cover letter still needs your own reason for applying.");
  return blocks;
}

export const canApprove = (r: Reviewed) => r.status === "needs_review" && approvalBlocks(r).length === 0;
