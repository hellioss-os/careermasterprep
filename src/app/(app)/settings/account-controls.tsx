"use client";
import { useRouter } from "next/navigation";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { authClient } from "@/lib/auth/client";
import { addSampleData, clearSampleData, deleteAccount } from "@/server/account/actions";

export function SampleData({ loaded }: { loaded: boolean }) {
  const router = useRouter();
  const add = useAction(addSampleData, () => router.refresh());
  const clear = useAction(clearSampleData, () => router.refresh());
  const error = add.error ?? clear.error;
  return (
    <div className="flex flex-col items-start gap-4">
      <p className="max-w-prose text-sm text-text-muted">
        {loaded
          ? "Three made-up jobs and two applications are in your account, each marked Sample. Removing them does not touch your own records."
          : "Add three made-up jobs and two applications to see how the app works. Each one is marked Sample, and you can remove them all at once."}
      </p>
      {error && <Notice tone="danger">{error}</Notice>}
      {loaded ? (
        <Button variant="secondary" pending={clear.pending} onClick={() => clear.run(null)}>
          {clear.pending ? "Removing…" : "Remove sample data"}
        </Button>
      ) : (
        <Button variant="secondary" pending={add.pending} onClick={() => add.run(null)}>
          {add.pending ? "Adding…" : "Add sample data"}
        </Button>
      )}
    </div>
  );
}

export function DeleteAccount({ email }: { email: string }) {
  const { run, pending, error } = useAction(deleteAccount, async () => {
    await authClient.signOut().catch(() => undefined);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/");
  });
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="danger">Delete my account</Button>
      </DialogTrigger>
      <DialogContent title="Delete your account?" description="This deletes your profile, jobs, applications, messages, CVs, uploaded files and practice history. It cannot be undone.">
        <form
          method="post"
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            run({ email: String(new FormData(e.currentTarget).get("email") ?? "") });
          }}
        >
          <Field label={`Type ${email} to confirm`}>
            <Input name="email" type="email" autoComplete="off" required />
          </Field>
          {error && <Notice tone="danger">{error}</Notice>}
          <Button type="submit" variant="danger" pending={pending}>
            {pending ? "Deleting…" : "Delete my account"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
