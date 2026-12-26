"use client";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useDeferredValue, useMemo, useState } from "react";
import { Badge, EngineBadge, SampleBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { EmptyState, Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import type { FactInput } from "@/lib/ai/types";
import { entryFromFact, LIMITS, newId } from "@/lib/cv/content";
import { layoutOf } from "@/lib/cv/blocks";
import { fitCv, printedLines } from "@/lib/cv/page";
import { allBullets, replaceBullet } from "@/lib/cv/suggestions";
import { checkTruth, type TruthJob } from "@/lib/cv/truth";
import type { CvContent, SectionLayout, TruthIssue } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { STAGE_LABELS, STAGE_TONES } from "@/lib/domain/stages";
import { isSent } from "@/lib/tracker/stages";
import { plural } from "@/lib/utils";
import { saveCvVersion } from "@/server/cv/actions";
import type { VersionUse } from "@/server/cv/queries";
import { useLeaveGuard } from "../use-leave-guard";
import { ComparePanel } from "./compare-panel";
import { ExportPanel } from "./export-panel";
import { AddFromFact, Sources } from "./fact-picker";
import { HistoryPanel, type Revision } from "./history-panel";
import { MarkedTextarea } from "./marked-textarea";
import { PagePanel } from "./page-panel";
import { PagePreview } from "./page-preview";
import { SuggestionsPanel } from "./suggestions-panel";
import { VersionActions } from "./version-actions";

type Props = {
  version: { id: string; name: string; jobId: string | null; content: CvContent; template: CvTemplate; updatedAt: string; isSample: boolean };
  facts: FactInput[];
  jobs: { id: string; label: string }[];
  /** The linked job as last saved, for the copied-words check. */
  job: TruthJob | null;
  uses: VersionUse[];
  today: string;
  timeZone: string;
  aiUnavailable: string | null;
  revisions: Revision[];
  /** What this CV was made from, to compare it with. */
  origin: { label: string; content: CvContent } | null;
};

const VIEWS = [
  ["edit", "Edit"],
  ["preview", "Preview"],
  ["compare", "Compare"],
  ["history", "History"],
] as const;

const LAYOUT_LABELS: Record<SectionLayout, string> = {
  entries: "Entries with dates and lines",
  compact: "Entries on one line, with lines below",
  list: "One bullet for each entry",
  line: "Names side by side",
  labels: "Labels, such as Tools: Excel",
};

const lineId = (id: string) => `line-${id}`;

function Issues({ issues }: { issues: TruthIssue[] | undefined }) {
  if (!issues?.length) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {issues.map((i, n) => (
        <li key={n} className={`border-l-4 py-1 pl-3 text-sm break-words ${i.level === "block" ? "border-danger text-danger" : "border-warning text-warning"}`}>
          {i.message}
        </li>
      ))}
    </ul>
  );
}

function MoveButtons({ what, index, count, onMove, onRemove }: { what: string; index: number; count: number; onMove: (by: -1 | 1) => void; onRemove: () => void }) {
  return (
    <div className="flex shrink-0">
      <Button variant="ghost" size="icon" aria-label={`Move ${what} up`} disabled={index === 0} onClick={() => onMove(-1)}>
        <ArrowUp aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" aria-label={`Move ${what} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
        <ArrowDown aria-hidden />
      </Button>
      <Button variant="ghost" size="icon" aria-label={`Remove ${what}`} onClick={onRemove}>
        <Trash2 aria-hidden />
      </Button>
    </div>
  );
}

const swap = <T,>(list: T[], at: number, by: -1 | 1) => {
  [list[at], list[at + by]] = [list[at + by]!, list[at]!];
};

function headline(content: CvContent, toFix: number, warnings: number, allowed: number | null) {
  if (printedLines(content).filter((l) => l !== content.fullName && l !== content.contactLine).length === 0) return "This CV has nothing in it yet";
  if (toFix > 0) return `${toFix === 1 ? "One thing has" : `${toFix} things have`} to be fixed before you can export this CV`;
  if (allowed !== null) return `This CV does not fit on ${allowed === 1 ? "one page" : `${allowed} pages`} yet`;
  return warnings > 0 ? `Ready to export, with ${plural(warnings, "line")} worth a second look` : "Every line has a confirmed fact behind it, so this CV is ready to export";
}

export function Editor({ version, facts, jobs, job, uses, today, timeZone, aiUnavailable, revisions, origin }: Props) {
  const router = useRouter();
  const [form, setForm] = useState({ name: version.name, jobId: version.jobId, content: version.content, template: version.template });
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("edit");
  const [saved, setSaved] = useState({ ...form, updatedAt: version.updatedAt });
  const { name, jobId, content, template } = form;
  const dirty = useMemo(() => JSON.stringify([form.name, form.jobId, form.content, form.template]) !== JSON.stringify([saved.name, saved.jobId, saved.content, saved.template]), [form, saved]);
  useLeaveGuard(dirty);

  const save = useAction(saveCvVersion, (result) => {
    const kept = result.content ?? content;
    setSaved({ name: form.name.trim(), jobId: form.jobId, content: kept, template: form.template, updatedAt: result.updatedAt });
    // Typing may have gone on while the save was under way. Then the newer words stay, still unsaved.
    setForm((now) => (now === form ? { name: form.name.trim(), jobId: form.jobId, content: kept, template: form.template } : now));
    router.refresh();
  });

  const checked = useDeferredValue(content);
  const issues = useMemo(() => checkTruth({ content: checked, facts, job, today }), [checked, facts, job, today]);
  const fit = useMemo(() => fitCv(checked, template), [checked, template]);
  const byLine = useMemo(() => Map.groupBy(issues, (i) => i.targetId), [issues]);
  const toFix = issues.filter((i) => i.level === "block").length;

  const edit = (change: (draft: CvContent) => void) =>
    setForm((now) => {
      const draft = structuredClone(now.content);
      change(draft);
      return { ...now, content: draft };
    });
  const goTo = (id: string) => {
    setView("edit");
    // The form may have been hidden until now.
    requestAnimationFrame(() => {
      const target = document.getElementById(lineId(id));
      target?.scrollIntoView({ block: "center" });
      target?.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
    });
  };
  const sent = uses.filter((u) => isSent(u.stage));
  const empty = printedLines(content).length === 0;

  return (
    <>
      <PageHeader
        title={headline(checked, toFix, new Set(issues.map((i) => i.targetId)).size, fit.over ? fit.allowed : null)}
        lead={
          <span className="flex flex-wrap items-center gap-2 break-words">
            {name} {version.isSample && <SampleBadge />}
          </span>
        }
        actions={<VersionActions id={version.id} name={saved.name} jobId={saved.jobId} dirty={dirty} usedBy={uses.map((u) => u.company)} />}
      />
      {sent.length > 0 && (
        <Notice tone="warning" title={`You already used this version for ${sent.map((u) => u.company).join(", ")}`}>
          Duplicate it before you change anything, so you keep a record of what you sent.
        </Notice>
      )}

      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 border-y border-border bg-surface px-4 py-2 lg:mx-0 lg:rounded-lg lg:border lg:px-6">
        <div className="flex flex-wrap items-center gap-x-3 text-sm" role="status">
          <span className={dirty ? "font-semibold" : "text-text-muted"}>{dirty ? "Unsaved changes" : "All changes saved"}</span>
          {toFix > 0 && (
            <a href="#check" className="font-semibold text-danger underline">
              {toFix} to fix
            </a>
          )}
          {fit.over && (
            <a href="#layout" className="font-semibold text-warning underline">
              Too long
            </a>
          )}
        </div>
        <Button pending={save.pending} disabled={!dirty} onClick={() => save.run({ id: version.id, name, jobId, content, template, updatedAt: saved.updatedAt })}>
          {save.pending ? "Saving" : "Save"}
        </Button>
        {save.error && (
          <Notice tone="danger" className="w-full">
            {save.error}
          </Notice>
        )}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="What to show">
        {VIEWS.map(([key, label]) => (
          <Button key={key} size="sm" variant={view === key ? "primary" : "secondary"} aria-pressed={view === key} onClick={() => setView(key)}>
            {label}
          </Button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start">
        {view !== "edit" && (
          <div className="flex min-w-0 flex-col gap-6">
            {view === "preview" && (
              <Exhibit title={`Preview, ${plural(fit.pages.length, "page")}`} source="this CV as it is now, saved or not">
                {empty ? <EmptyState title="Nothing to show yet">Add a line and it appears here.</EmptyState> : <PagePreview pages={fit.pages} template={template} />}
              </Exhibit>
            )}
            {view === "compare" && <ComparePanel origin={origin} content={checked} />}
            {view === "history" && (
              <HistoryPanel
                versionId={version.id}
                updatedAt={saved.updatedAt}
                revisions={revisions}
                content={checked}
                timeZone={timeZone}
                dirty={dirty}
                onRestored={(result) => {
                  const restored = { name: saved.name, jobId: saved.jobId, content: result.content ?? content, template: result.template };
                  setForm(restored);
                  setSaved({ ...restored, updatedAt: result.updatedAt });
                  setView("preview");
                  router.refresh();
                }}
              />
            )}
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-6" hidden={view !== "edit"}>
          <Exhibit title="Version">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name of this version" error={save.fieldErrors.name}>
                <Input value={name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="For a job">
                <Select value={jobId ?? ""} onChange={(e) => setForm({ ...form, jobId: e.target.value || null })}>
                  <option value="">No particular job</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </Exhibit>

          <Exhibit title="Top of the page">
            <div className="flex flex-col gap-4">
              <Field label="Full name">
                <Input value={content.fullName} maxLength={120} autoComplete="name" onChange={(e) => edit((c) => void (c.fullName = e.target.value))} />
              </Field>
              <Field label="Contact line" hint="City, phone, email and links, with | between them. Write [Portfolio](https://…) to show a word for a link. This line is not checked against your facts.">
                <Input value={content.contactLine} maxLength={300} onChange={(e) => edit((c) => void (c.contactLine = e.target.value))} />
              </Field>
              <div id={lineId("summary")} className="flex flex-col gap-1.5">
                <Field label="Summary (optional)">
                  <MarkedTextarea what="the summary" className="field-sizing-content" value={content.summary.text} maxLength={800} onText={(text) => edit((c) => void (c.summary.text = text))} />
                </Field>
                {(content.summary.text.trim() || content.summary.factIds.length > 0) && (
                  <Sources line="the summary" factIds={content.summary.factIds} facts={facts} max={12} onChange={(ids) => edit((c) => void (c.summary.factIds = ids))} />
                )}
                <Issues issues={byLine.get("summary")} />
              </div>
            </div>
          </Exhibit>

          {content.sections.map((section, s) => {
            const label = section.title.trim() || "Untitled section";
            return (
              <Exhibit
                key={section.id}
                title={label}
                flush
                actions={
                  <MoveButtons
                    what={`section ${label}`}
                    index={s}
                    count={content.sections.length}
                    onMove={(by) => edit((c) => swap(c.sections, s, by))}
                    onRemove={() => (section.entries.length === 0 || window.confirm(`Remove “${label}” and everything in it?`)) && edit((c) => void c.sections.splice(s, 1))}
                  />
                }
              >
                <div id={lineId(section.id)} className="flex flex-col gap-3 px-4 pb-4 lg:px-6">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Section title">
                      <Input value={section.title} maxLength={80} onChange={(e) => edit((c) => void (c.sections[s]!.title = e.target.value))} />
                    </Field>
                    <Field label="Printed as">
                      <Select value={section.layout ?? layoutOf(section, template)} onChange={(e) => edit((c) => void (c.sections[s]!.layout = e.target.value as SectionLayout))}>
                        {Object.entries(LAYOUT_LABELS).map(([key, text]) => (
                          <option key={key} value={key}>
                            {text}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>
                  <Issues issues={byLine.get(section.id)} />
                </div>
                {section.entries.map((entry, n) => {
                  const entryLabel = entry.heading.trim() || entry.organization.trim() || `entry ${n + 1}`;
                  return (
                    <div key={entry.id} id={lineId(entry.id)} className="flex flex-col gap-4 border-t border-border px-4 py-4 lg:px-6">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="min-w-0 text-sm font-semibold break-words">{entry.heading.trim() || entry.organization.trim() || "Entry without a heading"}</h3>
                        <MoveButtons
                          what={entryLabel}
                          index={n}
                          count={section.entries.length}
                          onMove={(by) => edit((c) => swap(c.sections[s]!.entries, n, by))}
                          onRemove={() => (entry.bullets.length === 0 || window.confirm(`Remove “${entryLabel}” and its lines?`)) && edit((c) => void c.sections[s]!.entries.splice(n, 1))}
                        />
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Role, degree or title" className="sm:col-span-2">
                          <Input value={entry.heading} maxLength={200} onChange={(e) => edit((c) => void (c.sections[s]!.entries[n]!.heading = e.target.value))} />
                        </Field>
                        <Field label="Organisation">
                          <Input value={entry.organization} maxLength={200} onChange={(e) => edit((c) => void (c.sections[s]!.entries[n]!.organization = e.target.value))} />
                        </Field>
                        <Field label="Dates">
                          <Input value={entry.dates} maxLength={80} placeholder="Jun 2025 – Aug 2025" onChange={(e) => edit((c) => void (c.sections[s]!.entries[n]!.dates = e.target.value))} />
                        </Field>
                        <Field label="Place (optional)">
                          <Input value={entry.place ?? ""} maxLength={120} placeholder="Jakarta, Indonesia" onChange={(e) => edit((c) => void (c.sections[s]!.entries[n]!.place = e.target.value || undefined))} />
                        </Field>
                        <Field label="Link (optional)">
                          <Input value={entry.url ?? ""} maxLength={300} inputMode="url" placeholder="https://" onChange={(e) => edit((c) => void (c.sections[s]!.entries[n]!.url = e.target.value || undefined))} />
                        </Field>
                      </div>
                      <div className="flex flex-col gap-1.5">
                        <Sources line={entryLabel} factIds={entry.factIds} facts={facts} max={LIMITS.factsPerLine} onChange={(ids) => edit((c) => void (c.sections[s]!.entries[n]!.factIds = ids))} />
                        <Issues issues={byLine.get(entry.id)} />
                      </div>
                      {entry.bullets.length > 0 && (
                        <ol className="flex flex-col gap-4 border-l border-border pl-3 sm:pl-4">
                          {entry.bullets.map((bullet, b) => (
                            <li key={bullet.id} id={lineId(bullet.id)} className="flex flex-col gap-1.5">
                              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-2">
                                <MarkedTextarea
                                  what={`line ${b + 1} of ${entryLabel}`}
                                  aria-label={`Line ${b + 1} of ${entryLabel}`}
                                  className="field-sizing-content min-h-16"
                                  rows={2}
                                  value={bullet.text}
                                  maxLength={LIMITS.bulletText}
                                  onText={(text) => edit((c) => void (c.sections[s]!.entries[n]!.bullets[b]!.text = text))}
                                />
                                <div className="self-end sm:self-start">
                                  <MoveButtons
                                    what={`line ${b + 1}`}
                                    index={b}
                                    count={entry.bullets.length}
                                    onMove={(by) => edit((c) => swap(c.sections[s]!.entries[n]!.bullets, b, by))}
                                    onRemove={() => edit((c) => void c.sections[s]!.entries[n]!.bullets.splice(b, 1))}
                                  />
                                </div>
                              </div>
                              <Sources
                                line={`line ${b + 1} of ${entryLabel}`}
                                factIds={bullet.factIds}
                                facts={facts}
                                max={LIMITS.factsPerLine}
                                onChange={(ids) => edit((c) => void (c.sections[s]!.entries[n]!.bullets[b]!.factIds = ids))}
                              />
                              <Issues issues={byLine.get(bullet.id)} />
                            </li>
                          ))}
                        </ol>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        className="self-start"
                        disabled={entry.bullets.length >= LIMITS.bullets}
                        aria-label={`Add a line to ${entryLabel}`}
                        // A new line most likely rests on the same facts as its entry.
                        onClick={() => edit((c) => void c.sections[s]!.entries[n]!.bullets.push({ id: newId(), text: "", factIds: entry.factIds }))}
                      >
                        Add a line
                      </Button>
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-2 border-t border-border px-4 py-3 lg:px-6">
                  <AddFromFact facts={facts} disabled={section.entries.length >= LIMITS.entries} onPick={(f) => edit((c) => void c.sections[s]!.entries.push(entryFromFact(f, today)))} />
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={section.entries.length >= LIMITS.entries}
                    onClick={() => edit((c) => void c.sections[s]!.entries.push({ id: newId(), heading: "", organization: "", dates: "", factIds: [], bullets: [] }))}
                  >
                    Add a blank entry
                  </Button>
                </div>
              </Exhibit>
            );
          })}
          <Button
            variant="secondary"
            className="self-start"
            disabled={content.sections.length >= LIMITS.sections}
            onClick={() => edit((c) => void c.sections.push({ id: newId(), title: "New section", entries: [] }))}
          >
            Add a section
          </Button>
        </div>

        <div className="flex min-w-0 flex-col gap-6 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
          <div id="layout" className="scroll-mt-20">
            <PagePanel
              thumbnail={view !== "preview"}
              content={checked}
              template={template}
              fit={fit}
              job={job}
              empty={empty}
              onTemplate={(next) => setForm((now) => ({ ...now, template: next }))}
              onContent={(next) => setForm((now) => ({ ...now, content: next }))}
              onOpen={() => {
                setView("preview");
                window.scrollTo({ top: 0 });
              }}
            />
          </div>
          <div id="check" className="scroll-mt-20">
            <Exhibit title="Truth check" actions={<EngineBadge engine="rules" />} source={`your ${plural(facts.length, "confirmed fact")}`}>
              {issues.length === 0 ? (
                <p className="text-sm">{empty ? "Nothing to check yet." : "No problems found. One last question for each line: could you explain it in an interview?"}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {issues.map((i, n) => (
                    <li key={n}>
                      <button type="button" onClick={() => goTo(i.targetId)} className="flex min-h-11 w-full flex-col items-start gap-1 py-2 text-left text-sm hover:bg-bg">
                        <Badge tone={i.level === "block" ? "danger" : "warning"}>{i.level === "block" ? "Must fix" : "Look again"}</Badge>
                        <span className="break-words">{i.message}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Exhibit>
          </div>
          <ExportPanel
            id={version.id}
            reason={empty ? "Add something to this CV first." : toFix > 0 ? `Fix ${toFix === 1 ? "the problem" : `the ${toFix} problems`} above to export this CV.` : fit.over ? "Make it fit first. See Layout above." : dirty ? "Save your changes to export them." : null}
          />
          <SuggestionsPanel
            versionId={version.id}
            content={content}
            facts={facts}
            unavailable={aiUnavailable}
            textOf={(id) => allBullets(content).find((b) => b.id === id)?.text}
            onAccept={(s) => setForm((now) => ({ ...now, content: replaceBullet(now.content, s.bulletId, { text: s.after, factIds: s.factIds }) }))}
          />
          <UsedBy uses={uses} />
        </div>
      </div>
    </>
  );
}

export function UsedBy({ uses }: { uses: VersionUse[] }) {
  return (
    <Exhibit title="Applications using it" flush={uses.length > 0} source={uses.length ? "applications you logged" : undefined}>
      {uses.length === 0 ? (
        <EmptyState title="None yet">Choose this version on an application to keep a record of what you sent.</EmptyState>
      ) : (
        <ul className="border-t border-border">
          {uses.map((u) => (
            <li key={u.id} className="border-b border-border last:border-b-0">
              <Link href={`/applications/${u.id}`} className="flex min-h-11 items-center justify-between gap-2 px-4 py-2 text-sm hover:bg-bg lg:px-6">
                <span className="min-w-0 break-words">
                  <span className="font-semibold">{u.company}</span>
                  <span className="block text-text-muted">{u.roleTitle}</span>
                </span>
                <Badge tone={STAGE_TONES[u.stage]}>{STAGE_LABELS[u.stage]}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Exhibit>
  );
}
