"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { createCvVersion, deleteCvVersion } from "@/server/cv/actions";

export function VersionActions({ id, name, jobId, dirty, usedBy }: { id: string; name: string; jobId: string | null; dirty: boolean; usedBy: string[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const copy = useAction(createCvVersion, ({ id }) => router.push(`/cv/${id}`));
  const remove = useAction(deleteCvVersion, () => router.push("/cv"));
  return (
    <>
      <Button
        variant="secondary"
        disabled={dirty}
        title={dirty ? "Save your changes first" : undefined}
        pending={copy.pending}
        onClick={() => copy.run({ name: `${name.slice(0, 113)} (copy)`, start: "copy", sourceId: id, jobId })}
      >
        {copy.pending ? "Duplicating" : "Duplicate"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost">Delete</Button>
        </DialogTrigger>
        <DialogContent title="Delete this version?" description={`“${name}” will be removed for good. Your career facts stay.`}>
          {usedBy.length > 0 && <Notice tone="warning">{`Your ${usedBy.length === 1 ? "application" : "applications"} to ${usedBy.join(", ")} will no longer show which CV you sent.`}</Notice>}
          {remove.error && <Notice tone="danger">{remove.error}</Notice>}
          <div className="flex flex-wrap justify-end gap-2">
            <DialogClose asChild>
              <Button variant="secondary">Keep version</Button>
            </DialogClose>
            <Button variant="danger" pending={remove.pending} onClick={() => remove.run({ id })}>
              Delete version
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {copy.error && <Notice tone="danger">{copy.error}</Notice>}
    </>
  );
}
