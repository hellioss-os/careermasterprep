"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";

/** Deletes an uploaded file after asking. `goTo` leaves a page that is about the file. */
export function DeleteFile({ id, name, usedBy, goTo }: { id: string; name: string; usedBy: string[]; goTo?: string }) {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const remove = async () => {
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (response.redirected) throw new Error("You have been signed out. Sign in again in another tab, then try once more.");
      if (!response.ok && response.status !== 404) {
        const answer = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(answer?.error);
      }
      setOpen(false);
      if (goTo) router.push(goTo);
      router.refresh();
    } catch (e) {
      setError((e instanceof Error && !(e instanceof TypeError) && e.message) || "Could not reach the server. Check your connection and try again.");
    }
    setPending(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Delete ${name}`}>
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent title="Delete this file?" description={`“${name}” will be removed for good. Career facts you took from it stay.`}>
        {usedBy.length > 0 && <Notice tone="warning">{`${usedBy.map((n) => `“${n}”`).join(", ")} ${usedBy.length === 1 ? "is" : "are"} this file, and will have nothing to download afterwards.`}</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
        <div className="flex flex-wrap justify-end gap-2">
          <DialogClose asChild>
            <Button variant="secondary">Keep file</Button>
          </DialogClose>
          <Button variant="danger" pending={pending} onClick={remove}>
            Delete file
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
