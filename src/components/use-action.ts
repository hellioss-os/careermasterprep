"use client";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/lib/action";

/** Runs a server action and keeps its pending, error and field-error state. */
export function useAction<I, T>(action: (input: I) => Promise<ActionResult<T>>, onSuccess?: (data: T) => void) {
  const [pending, start] = useTransition();
  const [failure, setFailure] = useState<Extract<ActionResult<T>, { ok: false }> | null>(null);
  const run = (input: I) =>
    start(async () => {
      setFailure(null);
      try {
        const result = await action(input);
        if (result.ok) onSuccess?.(result.data);
        else setFailure(result);
      } catch (error) {
        // Next.js uses thrown values for redirects. Let those through.
        if (error && typeof error === "object" && "digest" in error) throw error;
        setFailure({ ok: false, error: "Could not reach the server. Check your connection and try again." });
      }
    });
  return { run, pending, error: failure?.error, fieldErrors: failure?.fieldErrors ?? {}, reset: () => setFailure(null) };
}
