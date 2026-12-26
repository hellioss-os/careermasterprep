"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/page";
import { useAction } from "@/components/use-action";
import { plural } from "@/lib/utils";
import { suggestFactsFromDocument } from "@/server/cv/actions";

export function FindFacts({ id, again }: { id: string; again: boolean }) {
  const router = useRouter();
  const [result, setResult] = useState<{ added: number; known: number } | null>(null);
  const { run, pending, error } = useAction(suggestFactsFromDocument, (r) => {
    setResult(r);
    router.refresh();
  });
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant={again ? "secondary" : "primary"} pending={pending} onClick={() => run({ id })}>
        {pending ? "Reading the file" : again ? "Look for facts again" : "Find career facts"}
      </Button>
      {error && <Notice tone="danger">{error}</Notice>}
      {result && result.added > 0 && (
        <Notice tone="success" title={`Found ${plural(result.added, "new fact")}`} className="w-full">
          <p>Nothing is confirmed yet. Check each one against what really happened, then confirm or correct it.</p>
          <Link href="/profile" className="inline-flex min-h-11 items-center font-semibold underline lg:min-h-0">
            Review the suggested facts
          </Link>
        </Notice>
      )}
      {result && result.added === 0 && (
        <Notice className="w-full" title={result.known > 0 ? "No new facts" : "No facts could be read with confidence"}>
          {result.known > 0 ? "Everything found here is already in your career facts." : "The rules look for headings such as Experience or Pendidikan, with dates next to each entry. "}
          {result.known === 0 && (
            <Link href="/profile" className="font-semibold underline">
              Add your facts by hand
            </Link>
          )}
        </Notice>
      )}
    </div>
  );
}
