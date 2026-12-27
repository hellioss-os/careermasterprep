"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { CV_TEMPLATES, CV_TEMPLATE_LABELS, MAX_BATCH, type CvTemplate } from "@/lib/domain/preparation";
import { cn, plural } from "@/lib/utils";
import { prepareSelected } from "./discover/actions";
import type { ExcerptFrom } from "@/lib/jobs/excerpt";
import { FullText, Problem } from "./full-text";

/** A vacancy from the public list, or a job the person has saved. A saved vacancy is always the job. */
export type Selected = { kind: "posting" | "job"; id: string; name: string; /** Set when only an excerpt is known, so the text is asked for. */ excerpt?: ExcerptFrom | null };

const same = (a: Selected, b: Pick<Selected, "kind" | "id">) => a.kind === b.kind && a.id === b.id;

const Context = createContext<{ items: Selected[]; change: (update: (items: Selected[]) => Selected[]) => void } | null>(null);

export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [items, change] = useState<Selected[]>([]);
  return <Context value={{ items, change }}>{children}</Context>;
}

export function useSelection() {
  const { items, change } = useContext(Context)!;
  return {
    items,
    full: items.length >= MAX_BATCH,
    has: (item: Pick<Selected, "kind" | "id">) => items.some((i) => same(i, item)),
    add: (item: Selected) => change((all) => (all.length >= MAX_BATCH || all.some((i) => same(i, item)) ? all : [...all, item])),
    remove: (item: Pick<Selected, "kind" | "id">) => change((all) => all.filter((i) => !same(i, item))),
    /** Keeps the place in the list when a vacancy becomes a saved job. */
    replace: (from: Pick<Selected, "kind" | "id">, to: Selected) => change((all) => all.map((i) => (same(i, from) ? to : i))),
    clear: () => change(() => []),
  };
}

export function SelectBox({ item, className }: { item: Selected; className?: string }) {
  const { has, add, remove, full } = useSelection();
  const checked = has(item);
  return (
    <label className={cn("-m-2 flex size-11 shrink-0 cursor-pointer items-center justify-center lg:-m-1 lg:size-7", className)}>
      <span className="sr-only">Select {item.name}</span>
      <input
        type="checkbox"
        className="size-5 cursor-pointer accent-accent disabled:cursor-not-allowed lg:size-4"
        checked={checked}
        disabled={full && !checked}
        onChange={(e) => (e.target.checked ? add(item) : remove(item))}
      />
    </label>
  );
}

const LAYOUTS: Record<CvTemplate, string> = {
  standard: "Plain headings and generous spacing. Any length.",
  one_page: "Dense, with your strongest lines only. Usual for a first job.",
  two_page: "Room for projects, activities and skills in full.",
};

/** Stays above the tab bar on phones and at the foot of the window on larger screens. */
export function SelectionBar() {
  const { items, full, clear, remove } = useSelection();
  const [open, setOpen] = useState(false);
  return (
    <>
      <p role="status" className="sr-only">
        {items.length ? `${items.length} selected.${full ? ` That is the most one batch can hold.` : ""}` : ""}
      </p>
      {items.length > 0 && (
        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-accent bg-surface p-2 pl-4 lg:bottom-4">
          <p className="mr-auto text-sm">
            <span className="font-semibold tabular-nums">{items.length} selected</span>
            {full && <span className="block text-xs text-text-muted">This is the most one batch can hold.</span>}
          </p>
          <Button variant="ghost" size="sm" onClick={clear}>
            Clear
          </Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>Prepare</Button>
            </DialogTrigger>
            <DialogContent title={`Prepare ${plural(items.length, "application")}`} description="Nothing is sent to employers. You review every document first, and you send each application yourself.">
              <PrepareForm
                items={items}
                onDone={clear}
                onRemove={(item) => {
                  remove(item);
                  if (items.length === 1) setOpen(false);
                }}
              />
            </DialogContent>
          </Dialog>
        </div>
      )}
    </>
  );
}

const SKIPPED = "Without it, the CV and the checks rest on the title and a few words.";

/** For the selection, and for one role on its own. */
export function PrepareForm({ items, onDone, onRemove }: { items: Selected[]; onDone?: () => void; onRemove?: (item: Selected) => void }) {
  const router = useRouter();
  const { run, pending, error } = useAction(prepareSelected, ({ batchId }) => {
    router.push(`/prepare/${batchId}`);
    onDone?.();
  });
  const ids = (kind: Selected["kind"]) => items.filter((i) => i.kind === kind).map((i) => i.id);
  const excerpts = items.filter((i) => i.excerpt);
  return (
    <form
      method="post"
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const texts = excerpts.flatMap(({ kind, id }) => {
          const text = String(data.get(`text ${id}`) ?? "").trim();
          return text ? [{ kind, id, text }] : [];
        });
        run({ postingIds: ids("posting"), jobIds: ids("job"), template: data.get("template") as CvTemplate, withCoverLetter: data.has("letter"), texts });
      }}
    >
      {onRemove && (
        <ul aria-label="Selected roles" className="max-h-40 divide-y divide-border overflow-y-auto rounded-md border border-border">
          {items.map((item) => (
            <li key={`${item.kind} ${item.id}`} className="flex items-center gap-2 pl-3 text-sm">
              <span className="min-w-0 flex-1 py-2 break-words">{item.name}</span>
              <Button variant="ghost" size="icon" aria-label={`Remove ${item.name}`} onClick={() => onRemove(item)}>
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {excerpts.length > 0 && (
        <section className="flex flex-col gap-3">
          {onRemove ? (
            <>
              <p className="text-sm">
                <span className="font-semibold">Only a short excerpt is known of {items.length === 1 ? "this role" : `${excerpts.length} of these roles`}.</span> Paste the full text so the CV can match it. {SKIPPED}
              </p>
              {excerpts.map((item) => (
                <details key={item.id} className="rounded-md border border-border px-3">
                  <summary className="min-h-11 py-3 text-sm font-semibold break-words text-accent-strong">Add the text: {item.name}</summary>
                  <div className="pb-3">
                    <FullText name={`text ${item.id}`} from={item.excerpt!} />
                  </div>
                </details>
              ))}
            </>
          ) : (
            <>
              <FullText name={`text ${excerpts[0]!.id}`} from={excerpts[0]!.excerpt!} />
              <Notice tone="warning">You can leave this empty. {SKIPPED}</Notice>
            </>
          )}
        </section>
      )}
      <fieldset className="flex flex-col">
        <legend className="mb-1 text-sm font-semibold">CV layout</legend>
        {CV_TEMPLATES.map((template) => (
          <label key={template} className="flex min-h-11 cursor-pointer items-start gap-3 py-1.5 text-sm">
            <input type="radio" name="template" value={template} defaultChecked={template === "one_page"} className="mt-0.5 size-5 shrink-0 accent-accent lg:size-4" />
            <span>
              <span className="font-semibold">{CV_TEMPLATE_LABELS[template]}</span>
              <span className="block text-text-muted">{LAYOUTS[template]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
        <input type="checkbox" name="letter" className="mt-0.5 size-5 shrink-0 accent-accent lg:size-4" />
        <span>
          <span className="font-semibold">Draft a cover letter for each one</span>
          <span className="block text-text-muted">A starting point from your confirmed facts, for you to edit.</span>
        </span>
      </label>
      <Problem>{error}</Problem>
      <Button type="submit" pending={pending}>
        {pending ? "Starting" : `Prepare ${plural(items.length, "application")}`}
      </Button>
    </form>
  );
}
