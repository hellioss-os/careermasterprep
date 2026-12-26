import { STAGE_LABELS, type Stage } from "@/lib/domain/stages";

/** Prepared means the documents are approved. Nothing has gone to the employer yet. */
export const isSent = (stage: Stage) => stage !== "preparing" && stage !== "prepared";

/** For badges and choices, where "Prepared" alone could be taken for sent. */
export const stageLabel = (stage: Stage) => (stage === "prepared" ? "Prepared, not sent" : STAGE_LABELS[stage]);
