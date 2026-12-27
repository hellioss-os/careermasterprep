"use client";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { tailorRole } from "./discover/actions";
import { FullText, Problem } from "./full-text";
import { PrepareForm, type Selected } from "./selection";

type Look = Pick<React.ComponentProps<typeof Button>, "variant" | "size">;

/** Saves the role, makes a CV for it and opens it. Asks for the text first when only an excerpt is known. */
export function TailorCv({ item, ...look }: { item: Selected } & Look) {
  const router = useRouter();
  const { run, pending, error, fieldErrors } = useAction(tailorRole, ({ cvVersionId }) => router.push(`/cv/${cvVersionId}`));
  // The layout can be changed on the CV itself.
  const start = (text?: string) => run({ kind: item.kind, id: item.id, template: "one_page", ...(text && { text }) });
  const label = pending ? "Making the CV" : "Tailor CV";
  if (!item.excerpt)
    return (
      <>
        <Button {...look} pending={pending} aria-label={`${label} for ${item.name}`} onClick={() => start()}>
          {label}
        </Button>
        {error && (
          <div className="order-last basis-full px-3">
            <Problem>{error}</Problem>
          </div>
        )}
      </>
    );
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button {...look} aria-label={`Tailor CV for ${item.name}`}>
          Tailor CV
        </Button>
      </DialogTrigger>
      <DialogContent title="Add the text of the vacancy first" description={`Only a short excerpt of ${item.name} is known.`}>
        <form
          method="post"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(String(new FormData(e.currentTarget).get("text") ?? ""));
          }}
        >
          <FullText name="text" from={item.excerpt} required error={fieldErrors.text} />
          <Notice tone="warning">Without the text, the CV can only follow the title and a few words. It cannot show which requirements you meet.</Notice>
          <Problem>{fieldErrors.text ? undefined : error}</Problem>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" pending={pending}>
              {pending ? "Making the CV" : "Save text and tailor CV"}
            </Button>
            <Button variant="secondary" disabled={pending} onClick={() => start()}>
              Tailor without the text
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The same queue as for several, with this one role in it. */
export function PrepareOne({ item, ...look }: { item: Selected } & Look) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button {...look} aria-label={`Prepare application for ${item.name}`}>
          Prepare application
        </Button>
      </DialogTrigger>
      <DialogContent title="Prepare 1 application" description={`For ${item.name}. Nothing is sent to employers. You review every document first, and you send it yourself.`}>
        <PrepareForm items={[item]} />
      </DialogContent>
    </Dialog>
  );
}
