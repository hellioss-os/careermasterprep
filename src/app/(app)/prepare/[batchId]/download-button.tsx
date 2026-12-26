"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/page";

/** Fetches a file, so that a refusal is shown as words here and not saved as a file. */
export function DownloadButton({ href, label }: { href: string; label: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const get = async () => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(href);
      if (response.redirected) setError("You have been signed out. Sign in again in another tab, then try once more.");
      else if (!response.ok) setError(((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? "The file could not be made. Try again.");
      else {
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "document");
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
    }
    setBusy(false);
  };
  return (
    <>
      <Button size="sm" variant="secondary" pending={busy} onClick={get}>
        {busy ? "Making the file…" : label}
      </Button>
      {error && (
        <Notice tone="danger" className="w-full">
          {error}
        </Notice>
      )}
    </>
  );
}
