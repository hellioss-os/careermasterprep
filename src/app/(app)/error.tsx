"use client";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex max-w-prose flex-col items-start gap-4 py-10">
      <h1 className="font-title text-2xl font-semibold">This page could not load</h1>
      <p className="text-text-muted">Your data has not changed. The database may be waking up, which takes a few seconds.</p>
      <Button onClick={reset}>Try again</Button>
    </div>
  );
}
