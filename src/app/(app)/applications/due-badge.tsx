import { Badge } from "@/components/ui/badge";
import { due } from "@/lib/tracker/next";

/** Says overdue or due soon in words. A date further off is plain text. */
export function DueBadge({ day, today }: { day: string; today: string }) {
  const { label, tone } = due(day, today);
  return tone ? <Badge tone={tone}>{label}</Badge> : <span className="text-sm whitespace-nowrap text-text-muted">{label}</span>;
}
