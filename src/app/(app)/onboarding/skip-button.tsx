"use client";
import { useRouter } from "next/navigation";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { skipOnboarding } from "@/server/profile/actions";

export function SkipButton() {
  const router = useRouter();
  const { run, pending } = useAction(skipOnboarding, () => router.push("/dashboard"));
  return (
    <Button variant="secondary" pending={pending} onClick={() => run(null)}>
      Skip for now
    </Button>
  );
}
