"use client";
import { Upload } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/page";

const MAX_BYTES = 4 * 1024 * 1024;
type State = { step: "idle" } | { step: "sending"; name: string; percent: number } | { step: "error"; message: string } | { step: "done"; id: string; name: string; existing: boolean };

export function Uploader({ primary }: { primary: boolean }) {
  const [state, setState] = useState<State>({ step: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  // On a slow device a file can be chosen before the page is ready to notice. Then it is picked up here.
  useEffect(() => {
    const early = input.current;
    if (early?.files?.length) early.dispatchEvent(new Event("change", { bubbles: true }));
  }, []);

  const send = (file: File) => {
    if (file.size > MAX_BYTES) {
      setState({ step: "error", message: `“${file.name}” is larger than 4 MB. Make it smaller, for example by compressing its pictures, and try again.` });
      return;
    }
    setState({ step: "sending", name: file.name, percent: 0 });
    const body = new FormData();
    body.set("file", file);
    // fetch cannot report how much of an upload has been sent.
    const request = new XMLHttpRequest();
    request.open("POST", "/api/documents");
    request.responseType = "json";
    request.upload.onprogress = (e) => e.lengthComputable && setState({ step: "sending", name: file.name, percent: Math.round((e.loaded / e.total) * 100) });
    request.onerror = () => setState({ step: "error", message: "The upload did not reach the server. Check your connection and try again." });
    request.onload = () => {
      const answer = request.response as { id?: string; fileName?: string; existing?: boolean; error?: string } | null;
      if (request.status < 300 && answer?.id) {
        setState({ step: "done", id: answer.id, name: answer.fileName ?? file.name, existing: Boolean(answer.existing) });
        router.refresh();
      } else if (request.responseURL.includes("/auth/")) setState({ step: "error", message: "You have been signed out. Sign in again in another tab, then try once more." });
      else setState({ step: "error", message: answer?.error ?? "The file could not be uploaded. Try again." });
    };
    request.send(body);
  };

  const sending = state.step === "sending";
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={input}
          type="file"
          accept=".docx,.pdf"
          className="sr-only"
          id="cv-file"
          tabIndex={-1}
          aria-label="Choose a DOCX or PDF file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) send(file);
          }}
        />
        <Button variant={primary ? "primary" : "secondary"} pending={sending} onClick={() => input.current?.click()}>
          <Upload aria-hidden />
          {sending ? "Uploading" : "Upload a file"}
        </Button>
        <p className="text-sm text-text-muted">DOCX or PDF, up to 4 MB. Stored privately.</p>
      </div>
      {sending && (
        <div className="flex flex-col gap-1 text-sm" role="status">
          <span className="break-words">{state.percent < 100 ? `Sending ${state.name}, ${state.percent}%` : `Checking and reading ${state.name}`}</span>
          <progress className="h-2 w-full max-w-sm accent-accent" max={100} value={state.percent < 100 ? state.percent : undefined} aria-label="Upload progress" />
        </div>
      )}
      {state.step === "error" && <Notice tone="danger">{state.message}</Notice>}
      {state.step === "done" && (
        <Notice tone="success" title={state.existing ? `You already have this file as “${state.name}”` : `Uploaded “${state.name}”`}>
          <Link href={`/cv/documents/${state.id}`} className="inline-flex min-h-11 items-center font-semibold underline lg:min-h-0">
            Find the career facts in it
          </Link>
        </Notice>
      )}
    </div>
  );
}
