import type { Tone } from "@/components/ui/badge";
import type { PreparationStatus } from "@/lib/domain/preparation";

export const STATUS_TONES: Record<PreparationStatus, Tone> = {
  queued: "neutral",
  preparing: "info",
  needs_review: "warning",
  approved: "success",
  awaiting_user_submission: "success",
  submitted: "info",
  failed: "danger",
  cancelled: "neutral",
};
