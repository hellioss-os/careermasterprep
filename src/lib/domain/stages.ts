export const STAGES = [
  "preparing",
  "submitted",
  "assessment",
  "interview",
  "offer",
  "accepted",
  "rejected",
  "withdrawn",
] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  preparing: "Preparing",
  submitted: "Submitted",
  assessment: "Assessment",
  interview: "Interview",
  offer: "Offer",
  accepted: "Accepted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

/** Stages where the person still has something to do or wait for. */
export const ACTIVE_STAGES = ["preparing", "submitted", "assessment", "interview", "offer"] as const satisfies readonly Stage[];
export const CLOSED_STAGES = ["accepted", "rejected", "withdrawn"] as const satisfies readonly Stage[];

export const isClosed = (stage: Stage) => (CLOSED_STAGES as readonly Stage[]).includes(stage);

export const STAGE_TONES: Record<Stage, "neutral" | "info" | "warning" | "success" | "danger"> = {
  preparing: "neutral",
  submitted: "info",
  assessment: "warning",
  interview: "warning",
  offer: "success",
  accepted: "success",
  rejected: "danger",
  withdrawn: "neutral",
};
