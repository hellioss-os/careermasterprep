import type { SessionView } from "@/server/interview/sessions";
import { cn } from "@/lib/utils";
import { DataExhibit } from "./data-exhibit";

/** `inlineExhibits` shows each exhibit where it was shared, for screens with no side column. */
export function Transcript({ turns, exhibits, inlineExhibits }: Pick<SessionView, "turns" | "exhibits"> & { inlineExhibits: "always" | "mobile" }) {
  return (
    <ol className="flex flex-col gap-4">
      {turns.map((turn) => {
        const exhibit = exhibits.find((e) => e.id === turn.exhibitId);
        const mine = turn.role === "candidate";
        return (
          <li key={turn.position} id={`turn-${turn.position}`} className="flex scroll-mt-4 flex-col gap-3">
            <div className={cn("max-w-prose", mine ? "ml-auto w-fit rounded-lg bg-accent-soft px-4 py-3 max-lg:ml-8 lg:ml-16" : "border-l-4 border-nav pl-4")}>
              <p className="text-xs font-semibold text-text-muted">{mine ? "You" : "Interviewer"}</p>
              <p className="break-words whitespace-pre-line">{turn.content}</p>
            </div>
            {exhibit && (
              <div className={cn(inlineExhibits === "mobile" && "lg:hidden")}>
                <DataExhibit exhibit={exhibit} />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
