"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/field";
import { Exhibit, Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import type { DocxParagraph } from "@/lib/cv/docx-edit";
import { numbersNotIn } from "@/lib/cv/numbers";
import { plural } from "@/lib/utils";
import { editDocumentText } from "@/server/cv/actions";
import { useLeaveGuard } from "../../use-leave-guard";

/** Changes chosen paragraphs and saves the result as a new file. */
export function ParagraphEditor({ id, paragraphs, factTexts }: { id: string; paragraphs: DocxParagraph[]; factTexts: string[] }) {
  const router = useRouter();
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const { run, pending, error } = useAction(editDocumentText, (saved) => {
    setDrafts({});
    router.push(`/cv/documents/${saved.id}?edited=1`);
  });
  const edits = paragraphs.filter((p) => drafts[p.index] !== undefined && drafts[p.index] !== p.text).map((p) => ({ index: p.index, text: drafts[p.index]! }));
  useLeaveGuard(edits.length > 0);
  const drop = (index: number) => setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([i]) => Number(i) !== index)));

  return (
    <Exhibit title="Change the wording" flush source="the paragraphs of your file, in order">
      <p className="px-4 pb-3 text-sm text-text-muted lg:px-6">Only the paragraphs you change are rewritten. Layout, styles and everything else in the file stay exactly as they are, and the original file is kept.</p>
      <ul className="border-t border-border">
        {paragraphs.map((p) => {
          const draft = drafts[p.index];
          const changed = draft !== undefined && draft !== p.text;
          const loose = changed ? numbersNotIn(draft, [p.text, ...factTexts]) : [];
          const name = p.text.trim().slice(0, 40);
          return (
            <li key={p.index} className="flex flex-col gap-2 border-b border-border px-4 py-2 last:border-b-0 lg:px-6">
              {draft === undefined ? (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 py-1.5 text-sm">
                    <p className="break-words whitespace-pre-wrap">{p.text}</p>
                    {p.locked && <p className="text-xs text-text-muted">Cannot be edited here. {p.locked}</p>}
                  </div>
                  {!p.locked && (
                    <Button variant="ghost" size="sm" aria-label={`Edit “${name}”`} onClick={() => setDrafts({ ...drafts, [p.index]: p.text })}>
                      Edit
                    </Button>
                  )}
                </div>
              ) : (
                <div className="flex flex-col gap-2 py-1">
                  <Textarea aria-label={`Text of “${name}”`} value={draft} maxLength={5000} autoFocus onChange={(e) => setDrafts({ ...drafts, [p.index]: e.target.value })} />
                  {p.mixedFormatting && (
                    <Notice tone="warning">This paragraph mixes styles, for example some words in bold. Once changed, {p.links.length ? "each part around a link" : "all of it"} takes the look of its first words.</Notice>
                  )}
                  {p.links.length > 0 && <p className="text-xs text-text-muted">Keep the linked words as they are: {p.links.map((l) => `“${l}”`).join(", ")}.</p>}
                  {loose.length > 0 && (
                    <Notice tone="warning">
                      {loose.map((n) => `“${n.text}”`).join(", ")} {loose.length === 1 ? "is" : "are"} neither in the original paragraph nor in your confirmed facts. Make sure you can back it up.
                    </Notice>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => drop(p.index)}>
                      {changed ? "Undo this change" : "Close"}
                    </Button>
                    {changed && <Badge tone="info">Changed</Badge>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="sticky bottom-14 z-10 flex flex-wrap items-center justify-between gap-2 rounded-b-lg border-t border-border bg-surface px-4 py-3 lg:bottom-0 lg:px-6">
        <span className="text-sm" role="status">
          {edits.length === 0 ? "No changes yet" : `${plural(edits.length, "paragraph")} changed, not saved`}
        </span>
        <Button pending={pending} disabled={edits.length === 0} onClick={() => run({ id, edits })}>
          {pending ? "Saving the new file" : "Save as a new file"}
        </Button>
        {error && (
          <Notice tone="danger" className="w-full">
            {error}
          </Notice>
        )}
      </div>
    </Exhibit>
  );
}
