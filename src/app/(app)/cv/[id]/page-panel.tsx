"use client";
import { useMemo, useState } from "react";
import { EngineBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Exhibit, Notice } from "@/components/ui/page";
import type { Fit } from "@/lib/cv/page";
import { proposeCuts, scorerFor, without } from "@/lib/cv/relevance";
import type { TruthJob } from "@/lib/cv/truth";
import type { CvContent } from "@/lib/domain/cv";
import { CV_TEMPLATE_LABELS, CV_TEMPLATES, type CvTemplate } from "@/lib/domain/preparation";
import { plural } from "@/lib/utils";
import { PagePreview } from "./page-preview";

const pagesOf = (n: number) => (n === 1 ? "one page" : `${n} pages`);

type Props = {
  content: CvContent;
  template: CvTemplate;
  fit: Fit;
  job: TruthJob | null;
  empty: boolean;
  thumbnail: boolean;
  onTemplate: (template: CvTemplate) => void;
  onContent: (content: CvContent) => void;
  onOpen: () => void;
};

/** Layout, page count, and what to leave out when the text does not fit. */
export function PagePanel({ content, template, fit, job, empty, thumbnail, onTemplate, onContent, onOpen }: Props) {
  const cuts = useMemo(() => (fit.over ? proposeCuts(content, template, scorerFor(job)) : []), [fit.over, content, template, job]);
  const [before, setBefore] = useState<CvContent | null>(null);
  return (
    <Exhibit title="Layout">
      <div className="flex flex-col gap-3">
        <Field label="Template">
          <Select value={template} onChange={(e) => onTemplate(e.target.value as CvTemplate)}>
            {CV_TEMPLATES.map((t) => (
              <option key={t} value={t}>
                {CV_TEMPLATE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        {!empty && (
          <p className="text-sm" role="status">
            {fit.over ? `Too long for ${pagesOf(fit.allowed!)}.` : `Fits on ${pagesOf(fit.pages.length)}, with text at ${fit.setting.body} points.`}
          </p>
        )}
        {!empty && template === "two_page" && fit.pages.length === 1 && (
          <Notice tone="warning">There is not enough here for two pages, and the text is not stretched to fill them. Add more facts, or use the one-page template.</Notice>
        )}
        {!empty && template === "standard" && fit.pages.length > 2 && <Notice tone="warning">Most firms expect one or two pages.</Notice>}
        {fit.over && cuts === null && <Notice tone="warning">Leaving lines out is not enough to make it fit. Shorten the skills or the summary, or choose another template.</Notice>}
        {fit.over && cuts !== null && cuts.length > 0 && (
          <div className="flex flex-col gap-2 border-l-4 border-warning pl-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{`Leave out ${plural(cuts.length, "item")} to make it fit`}</p>
              <EngineBadge engine="rules" />
            </div>
            <p className="text-text-muted">{job ? "These say the least about this job. The spacing is already at its tightest." : "These are the oldest or have no result in them. The spacing is already at its tightest."}</p>
            <ul className="flex max-h-60 flex-col gap-1.5 overflow-y-auto">
              {cuts.map((c) => (
                <li key={c.id} className="break-words">
                  {c.kind === "entry" ? `Whole entry: ${c.text}` : c.text}
                </li>
              ))}
            </ul>
            <Button
              size="sm"
              variant="secondary"
              className="self-start"
              onClick={() => {
                setBefore(content);
                onContent(without(content, cuts.map((c) => c.id)));
              }}
            >
              Leave these out
            </Button>
          </div>
        )}
        {before && !fit.over && (
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onClick={() => {
              onContent(before);
              setBefore(null);
            }}
          >
            Put back what was left out
          </Button>
        )}
        {!empty && thumbnail && (
          <button type="button" onClick={onOpen} aria-label="Open the full preview" className="hidden cursor-pointer lg:block">
            <PagePreview pages={fit.pages.slice(0, 1)} template={template} />
          </button>
        )}
      </div>
    </Exhibit>
  );
}
