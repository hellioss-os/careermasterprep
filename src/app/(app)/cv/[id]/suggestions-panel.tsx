"use client";
import { useState } from "react";
import { EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Exhibit, Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import type { FactInput } from "@/lib/ai/types";
import { factLabel } from "@/lib/cv/labels";
import type { Suggestion } from "@/lib/cv/suggestions";
import type { CvContent } from "@/lib/domain/cv";
import { plural } from "@/lib/utils";
import { suggestCvWording } from "@/server/cv/actions";

/** Made up. It is not about anyone, and never mixes with real lines. */
const EXAMPLE = {
  before: "Was responsible for helping with the weekly reports of the sales team",
  after: "Supported the sales team by preparing its weekly reports",
  reason: "Starts with the action and drops “was responsible for”. The claim stays the same size: supported, not led.",
  source: "Sales Intern, Example Trading. “Helped the sales team prepare weekly reports.”",
};

function Change({ before, after, reason, source, children }: { before: string; after: string; reason: string; source: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      <dl className="flex flex-col gap-2 break-words">
        <div>
          <dt className="text-xs text-text-muted">Before</dt>
          <dd>{before}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-muted">After</dt>
          <dd className="font-semibold">{after}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-muted">Reason</dt>
          <dd>{reason}</dd>
        </div>
        <div>
          <dt className="text-xs text-text-muted">Source</dt>
          <dd>{source}</dd>
        </div>
      </dl>
      {children}
    </div>
  );
}

type Props = {
  versionId: string;
  content: CvContent;
  facts: FactInput[];
  /** Why AI cannot be used, or null when it can. */
  unavailable: string | null;
  textOf: (bulletId: string) => string | undefined;
  onAccept: (s: Suggestion) => void;
};

export function SuggestionsPanel({ versionId, content, facts, unavailable, textOf, onAccept }: Props) {
  const [example, setExample] = useState(false);
  const [open, setOpen] = useState<Suggestion[]>([]);
  const [asked, setAsked] = useState<{ model: string | null; withheld: number; found: number; problem: string | null } | null>(null);
  const { run, pending, error } = useAction(suggestCvWording, (result) => {
    if (result.status !== "ok") {
      setOpen([]);
      setAsked({ model: null, withheld: 0, found: 0, problem: result.message });
      return;
    }
    setOpen(result.suggestions);
    setAsked({ model: result.model, withheld: result.withheld, found: result.suggestions.length, problem: null });
  });
  const close = (s: Suggestion) => setOpen((all) => all.filter((o) => o !== s));

  return (
    <Exhibit title="Wording suggestions" actions={asked?.model ? <EngineBadge engine="ai" model={asked.model} /> : undefined}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-muted">{unavailable ?? "AI can suggest clearer wording for lines that have a source. It sees only the facts linked to them, and nothing changes until you accept it."}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={unavailable !== null} pending={pending} onClick={() => run({ versionId, content })}>
            {pending ? "Asking for suggestions" : "Suggest wording"}
          </Button>
          <Button variant="ghost" aria-expanded={example} onClick={() => setExample(!example)}>
            {example ? "Hide the example" : "See an example"}
          </Button>
        </div>
        {error && <Notice tone="danger">{error}</Notice>}
        {asked?.problem && <Notice tone="warning">{asked.problem}</Notice>}
        {asked && !asked.problem && asked.found === 0 && <p className="text-sm">No wording changes were suggested.</p>}
        {asked && asked.withheld > 0 && <p className="text-sm text-text-muted">{plural(asked.withheld, "suggestion")} left out for saying more than your facts do.</p>}
        {open.map((s) => (
          <div key={s.bulletId} className="border-t border-border pt-3">
            <Change
              before={s.before}
              after={s.after}
              reason={s.reason || "No reason given."}
              source={s.factIds.flatMap((id) => facts.find((f) => f.id === id) ?? []).map(factLabel).join("; ")}
            >
              {s.warnings.map((w) => (
                <Notice key={w} tone="warning">
                  {w}
                </Notice>
              ))}
              {textOf(s.bulletId) === s.before ? (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      onAccept(s);
                      close(s);
                    }}
                  >
                    Accept
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => close(s)}>
                    Reject
                  </Button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-text-muted">You have changed this line since.</span>
                  <Button size="sm" variant="secondary" onClick={() => close(s)}>
                    Dismiss
                  </Button>
                </div>
              )}
            </Change>
          </div>
        ))}
        {example && (
          <div className="flex flex-col gap-3 rounded-md border border-border bg-bg p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <EngineBadge engine="demo" />
              <span>About a made-up person, not you.</span>
            </div>
            <Change {...EXAMPLE} />
          </div>
        )}
      </div>
    </Exhibit>
  );
}
