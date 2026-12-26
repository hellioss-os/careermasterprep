/** Prepared is never submitted. Only the person can say that an application was sent. */
export const PREPARATION_STATUSES = ["queued", "preparing", "needs_review", "approved", "awaiting_user_submission", "submitted", "failed", "cancelled"] as const;
export type PreparationStatus = (typeof PREPARATION_STATUSES)[number];
export const PREPARATION_LABELS: Record<PreparationStatus, string> = {
  queued: "Waiting",
  preparing: "Preparing",
  needs_review: "Needs your review",
  approved: "Approved",
  awaiting_user_submission: "Ready for you to submit",
  submitted: "Submitted by you",
  failed: "Could not be prepared",
  cancelled: "Cancelled",
};
/** Most jobs one batch may hold. */
export const MAX_BATCH = 20;

export const CV_TEMPLATES = ["standard", "one_page", "two_page"] as const;
export type CvTemplate = (typeof CV_TEMPLATES)[number];
export const CV_TEMPLATE_LABELS: Record<CvTemplate, string> = { standard: "Standard", one_page: "Compact, one page", two_page: "Detailed, two pages" };
