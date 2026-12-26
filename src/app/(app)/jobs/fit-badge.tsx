import { Badge, type Tone } from "@/components/ui/badge";
import { GATE_LABELS } from "@/lib/jobs/gates";
import type { JobRow } from "@/lib/jobs/list";

const TONES: Record<string, Tone> = { Strong: "success", Good: "success", Moderate: "info", Weak: "warning", Poor: "warning" };

/** Fit as one line for a list. A failed eligibility check takes the place of the band. */
export function FitSummary({ fit }: { fit: JobRow["fit"] }) {
  if (!fit) return <span className="text-text-muted">Not checked</span>;
  const failed = fit.failed.filter((key) => key !== "deadline");
  return (
    <span className="flex flex-col items-start gap-1">
      {failed.length ? (
        <>
          <Badge tone="danger">Not eligible as stated</Badge>
          <span className="text-xs text-text-muted">{failed.map((key) => GATE_LABELS[key]).join(", ")}</span>
        </>
      ) : fit.failed.length ? (
        <Badge tone="danger">Closed</Badge>
      ) : fit.score === null ? (
        <span className="text-text-muted">Not enough information</span>
      ) : (
        <Badge tone={TONES[fit.band]}>
          {fit.band}, {fit.score}
        </Badge>
      )}
      {fit.outOfDate && <span className="text-xs text-warning">Out of date</span>}
    </span>
  );
}
