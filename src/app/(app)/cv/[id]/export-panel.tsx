"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Exhibit, Notice } from "@/components/ui/page";
import { plural } from "@/lib/utils";

type Format = "pdf" | "docx";
type Result = { ok: true; format: Format; pages: number | null } | { ok: false; error: string };

/** `reason` says why export is not possible now, or is null. */
export function ExportPanel({ id, reason }: { id: string; reason: string | null }) {
  const [busy, setBusy] = useState<Format | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const get = async (format: Format) => {
    setBusy(format);
    setResult(null);
    try {
      const response = await fetch(`/api/cv/${id}/export?format=${format}`);
      // Without a session the request ends at the sign-in page, which must not be saved as a CV.
      if (response.redirected) setResult({ ok: false, error: "You have been signed out. Sign in again in another tab, then try once more." });
      else if (!response.ok) {
        const answer = (await response.json().catch(() => null)) as { error?: string } | null;
        setResult({ ok: false, error: answer?.error ?? "The file could not be made. Try again." });
      } else {
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? `CV.${format}`);
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
        setResult({ ok: true, format, pages: Number(response.headers.get("x-page-count")) || null });
      }
    } catch {
      setResult({ ok: false, error: "Could not reach the server. Check your connection and try again." });
    }
    setBusy(null);
  };

  return (
    <Exhibit title="Export">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-muted">{reason ?? "One column with real text, so both Word and applicant systems can read it. The Word file has the same layout and can be edited."}</p>
        <div className="flex flex-wrap gap-2">
          {(["pdf", "docx"] as const).map((format) => (
            <Button key={format} variant="secondary" disabled={reason !== null || busy !== null} aria-busy={busy === format || undefined} onClick={() => get(format)}>
              {busy === format ? "Making the file" : `Export ${format.toUpperCase()}`}
            </Button>
          ))}
        </div>
        {result && !result.ok && <Notice tone="danger">{result.error}</Notice>}
        {result?.ok && (
          <Notice tone={result.pages && result.pages > 2 ? "warning" : "success"} title={`Exported ${result.format.toUpperCase()}${result.pages ? `, ${plural(result.pages, "page")}` : ""}`}>
            <p>We read the finished file back and every line is in it.</p>
            {result.pages !== null && result.pages > 2 && <p>Most firms expect one or two pages. Shorten the lines that matter least for this role.</p>}
          </Notice>
        )}
      </div>
    </Exhibit>
  );
}
