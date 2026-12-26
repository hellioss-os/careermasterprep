import Link from "next/link";
import { Badge, EngineBadge, type Tone } from "@/components/ui/badge";
import { Exhibit, Notice } from "@/components/ui/page";
import type { JobFit } from "@/db";
import { FIT_DIMENSIONS, fitBand, type FitDimension, type FitGate } from "@/lib/domain/fit";
import { GATE_LABELS } from "@/lib/jobs/gates";
import { SCORING_RULE } from "@/lib/jobs/fit";

const VERDICTS: Record<FitGate["verdict"], { label: string; tone: Tone }> = {
  fail: { label: "Not met", tone: "danger" },
  flag: { label: "Check this", tone: "warning" },
  unverified: { label: "Not confirmed", tone: "neutral" },
  pass: { label: "Met", tone: "success" },
};
const verdictLabel = (g: FitGate) => (g.key === "deadline" && g.verdict !== "unverified" ? (g.verdict === "fail" ? "Closed" : "Open") : VERDICTS[g.verdict].label);
const ORDER = Object.keys(VERDICTS);
const names = new Intl.ListFormat("en-GB");

function Quote({ children }: { children: string }) {
  return <blockquote className="border-l-2 border-border pl-3 text-sm break-words text-text-muted">“{children}”</blockquote>;
}

export function Eligibility({ gates }: { gates: FitGate[] }) {
  const silent = gates.filter((g) => g.verdict === "unverified" && !g.jobQuote);
  const stated = gates.filter((g) => !silent.includes(g)).sort((a, b) => ORDER.indexOf(a.verdict) - ORDER.indexOf(b.verdict));
  return (
    <Exhibit title="Eligibility" source="the saved job text and what you declared in your profile" actions={<EngineBadge engine="rules" />} flush>
      <ul className="divide-y divide-border">
        {stated.map((g) => (
          <li key={g.key} className="grid gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[11rem_1fr] lg:px-6">
            <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
              <span className="text-sm font-semibold">{GATE_LABELS[g.key]}</span>
              <Badge tone={VERDICTS[g.verdict].tone}>{verdictLabel(g)}</Badge>
            </div>
            <div className="flex min-w-0 flex-col gap-1.5">
              <p className="text-sm">{g.reason}</p>
              {g.jobQuote && <Quote>{g.jobQuote}</Quote>}
            </div>
          </li>
        ))}
        {silent.length > 0 && (
          <li className="grid gap-x-4 gap-y-1.5 px-4 py-3 sm:grid-cols-[11rem_1fr] lg:px-6">
            <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
              <span className="text-sm font-semibold">Not in the posting</span>
              <Badge>Not confirmed</Badge>
            </div>
            <p className="text-sm">
              Nothing found about {names.format(silent.map((g) => GATE_LABELS[g.key].toLowerCase()))}. That does not mean there is no limit. Employers often state these only on their own site, so check there.
            </p>
          </li>
        )}
      </ul>
    </Exhibit>
  );
}

/** One fact often answers several requests. It is shown once, beside all of them. */
function byFact(evidence: FitDimension["evidence"]) {
  const groups = new Map<string, { text: string; quotes: Set<string> }>();
  for (const e of evidence) {
    const key = e.factId ?? e.factText;
    const group = groups.get(key) ?? { text: e.factText, quotes: new Set() };
    groups.set(key, group);
    group.quotes.add(e.jobQuote);
  }
  return [...groups.values()];
}

function Dimension({ d }: { d: FitDimension }) {
  const { label, weight } = FIT_DIMENSIONS[d.key];
  return (
    <li className="flex flex-col gap-3 border-t border-border px-4 py-4 lg:px-6">
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="text-sm font-semibold">
            {label} <span className="font-normal text-text-muted">({weight}% of the total)</span>
          </h3>
          <span className="shrink-0 text-sm font-semibold tabular-nums">{d.score ?? <span className="font-normal text-text-muted">No evidence</span>}</span>
        </div>
        {d.score !== null && (
          <div aria-hidden className="h-2 rounded-sm bg-bg">
            <div className="h-2 rounded-sm bg-accent" style={{ width: `${d.score}%` }} />
          </div>
        )}
      </div>
      {d.evidence.length > 0 && (
        <ul className="flex flex-col gap-3">
          {byFact(d.evidence).map(({ text, quotes }, i) => (
            <li key={i} className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              <p className="min-w-0 break-words">
                <span className="sr-only">You: </span>
                {text}
              </p>
              <div className="flex min-w-0 flex-col gap-1.5">
                {[...quotes].map((quote) => (
                  <Quote key={quote}>{quote}</Quote>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
      {d.gaps.length > 0 && (
        <ul className="flex list-disc flex-col gap-0.5 pl-5 text-sm text-text-muted">
          {d.gaps.map((gap) => (
            <li key={gap}>{gap}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function FitReport({ fit, gates, outOfDate, checkedAt, factCount, buttons }: { fit: JobFit | null; gates: FitGate[]; outOfDate: boolean; checkedAt: string; factCount: number; buttons: React.ReactNode }) {
  if (!fit)
    return (
      <Exhibit title="Fit">
        <div className="flex flex-col gap-4 pt-1">
          <p className="text-sm">This job has not been checked against your facts yet.</p>
          {buttons}
        </div>
      </Exhibit>
    );
  const band = fitBand(fit.score, fit.coverage);
  const failed = gates.filter((g) => g.verdict === "fail");
  const scored = fit.dimensions.filter((d) => d.score !== null);
  const closed = failed.length > 0 && failed.every((g) => g.key === "deadline");
  return (
    <Exhibit title="Fit" source={`your confirmed facts, your profile and the saved job text, checked ${checkedAt}`} actions={<EngineBadge engine={fit.engine} model={fit.model} />} flush>
      <div className="flex flex-col gap-3 px-4 pt-1 pb-4 lg:px-6">
        {failed.length > 0 ? (
          <>
            <p className="font-title text-xl font-semibold text-danger">{closed ? "Closed" : "Not eligible as stated"}</p>
            <p className="text-sm">
              {failed.map((g) => g.reason).join(" ")} The overall score is not shown because of this. If the reading is wrong, correct the job or{" "}
              <Link href="/profile" className="font-semibold text-accent-strong underline">
                your profile
              </Link>{" "}
              and check again.
            </p>
          </>
        ) : (
          <>
            <p className="font-title text-xl font-semibold">{band === "Not enough information" ? band : `${band} fit, ${fit.score} out of 100`}</p>
            <p className="text-sm">
              {scored.length
                ? `Based on ${names.format(scored.map((d) => FIT_DIMENSIONS[d.key].label.toLowerCase()))}, which cover ${fit.coverage}% of the total weight.${band === "Not enough information" ? " A score needs at least 60%." : ""}`
                : "None of the parts below has evidence yet."}
            </p>
          </>
        )}
        <p className="max-w-prose text-sm text-text-muted">
          {fit.engine === "rules" ? SCORING_RULE : "AI scored each part from your confirmed facts. Any score without a fact and a quote behind it was removed. Eligibility comes from fixed rules, not from AI."} This is guidance for your decision, not your chance of an offer.
        </p>
        {factCount === 0 && (
          <Notice title="You have no confirmed career facts">
            Skills and experience cannot be scored without them.{" "}
            <Link href="/profile" className="font-semibold text-accent-strong underline">
              Add career facts
            </Link>
          </Notice>
        )}
        {outOfDate && <Notice tone="warning">This check is out of date. Your facts or profile have changed since.</Notice>}
        {buttons}
      </div>
      <ul>
        {fit.dimensions.map((d) => (
          <Dimension key={d.key} d={d} />
        ))}
      </ul>
    </Exhibit>
  );
}
