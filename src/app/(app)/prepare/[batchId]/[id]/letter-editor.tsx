"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { hasGap, MAX_LETTER } from "@/lib/preparation/letter";
import { saveLetter } from "@/server/preparation/actions";
import { DownloadButton } from "../download-button";

/** Give this a key of the saved letter, so a save starts it fresh. */
export function LetterEditor({ id, letter, ai, editable, href }: { id: string; letter: string; ai: boolean; editable: boolean; href: string }) {
  const [text, setText] = useState(letter);
  const [copied, setCopied] = useState<string | null>(null);
  const save = useAction(saveLetter);
  const dirty = text !== letter;
  const gap = hasGap(text);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied.");
    } catch {
      setCopied("The browser did not allow copying. Select the text and copy it yourself.");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">
        {ai
          ? "AI drafted this from your confirmed facts. Paragraphs that said more than your facts do were left out."
          : "A plain outline filled with your confirmed facts. No AI was used. What you change here is yours and is not checked against your facts."}
      </p>
      {editable ? (
        <form
          method="post"
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            save.run({ id, text, before: letter });
          }}
        >
          <Field label="Letter" hint="Clear it to apply without a letter." error={save.fieldErrors.text}>
            <Textarea value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_LETTER} rows={18} />
          </Field>
          {gap && (
            <Notice tone="warning" title="Your reason is missing">
              Replace the part in square brackets with why you want this role. Only you know that, so nothing was written for you.
            </Notice>
          )}
          {save.error && <Notice tone="danger">{save.error}</Notice>}
          <Button type="submit" className="self-start" pending={save.pending} disabled={!dirty}>
            {save.pending ? "Saving…" : dirty ? "Save letter" : "Saved"}
          </Button>
        </form>
      ) : (
        <p className="max-w-prose text-sm whitespace-pre-wrap">{letter}</p>
      )}
      {text.trim() && (
        <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <Button size="sm" variant="secondary" onClick={copy}>
            Copy text
          </Button>
          {!gap && !dirty && (
            <>
              <DownloadButton href={`${href}?format=docx`} label="Download DOCX" />
              <DownloadButton href={`${href}?format=txt`} label="Download text" />
            </>
          )}
          {(gap || dirty) && <p className="text-sm text-text-muted">{gap ? "Downloads open once your reason is in." : "Save the letter to download it."}</p>}
          <p role="status" className="text-sm text-text-muted">
            {copied}
          </p>
        </div>
      )}
    </div>
  );
}
