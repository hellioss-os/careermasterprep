"use client";
import { useRouter } from "next/navigation";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { startInterviewSession } from "@/server/interview/actions";

export function StartButton({ scriptId, applicationId, label, about, variant }: { scriptId: string; applicationId?: string | null; label: string; about?: string; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const { run, pending, error } = useAction(startInterviewSession, (id) => router.push(`/interview/${id}`));
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant={variant} pending={pending} onClick={() => run({ scriptId, applicationId })} aria-label={about}>
        {pending ? "Starting…" : label}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
