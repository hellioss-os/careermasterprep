"use client";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { linkCv } from "@/server/applications/actions";

/** Give this a key of the linked CV id. */
export function CvPicker({ id, current, choices }: { id: string; current: string | null; choices: { id: string; name: string }[] }) {
  const [chosen, setChosen] = useState(current ?? "");
  const { run, pending, error } = useAction(linkCv);
  return (
    <form
      method="post"
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        run({ id, cvVersionId: chosen || null });
      }}
    >
      <Field label="CV version you use here">
        <Select value={chosen} onChange={(e) => setChosen(e.target.value)}>
          <option value="">No CV linked</option>
          {choices.map((cv) => (
            <option key={cv.id} value={cv.id}>
              {cv.name}
            </option>
          ))}
        </Select>
      </Field>
      {chosen !== (current ?? "") && (
        <Button type="submit" variant="secondary" size="sm" pending={pending} className="self-start">
          {pending ? "Saving…" : chosen ? "Link this CV" : "Remove the link"}
        </Button>
      )}
      {error && <Notice tone="danger">{error}</Notice>}
    </form>
  );
}
