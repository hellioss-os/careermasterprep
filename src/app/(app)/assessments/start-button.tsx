"use client";
import { useRouter } from "next/navigation";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { startAssessment } from "@/server/assessments/actions";

export function StartButton({ setId, label, about, variant }: { setId: string; label: string; about?: string; variant?: "primary" | "secondary" }) {
  const router = useRouter();
  const { run, pending, error } = useAction(startAssessment, (id) => router.push(`/assessments/${id}`));
  return (
    <div className="flex flex-col items-start gap-1">
      <Button variant={variant} pending={pending} onClick={() => run({ setId })} aria-label={about}>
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
