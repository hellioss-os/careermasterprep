import "server-only";
import { Document, Packer, Paragraph, TextRun } from "docx";
import { hasGap } from "@/lib/preparation/letter";
import { fileResponse, isId, problem } from "@/server/documents/http";
import { cleanFileName, TYPES } from "@/server/documents/inspect";
import { loadPreparations } from "./queries";

/** A4, one paragraph per block of text. Single line breaks stay line breaks. */
export async function letterDocx(text: string): Promise<Uint8Array> {
  const children = text.split(/\n{2,}/).map(
    (block) =>
      new Paragraph({
        spacing: { after: 200, line: 276 },
        children: block.split("\n").map((line, i) => new TextRun({ text: line, break: i ? 1 : 0 })),
      }),
  );
  const document = new Document({
    title: "Cover letter",
    creator: "",
    lastModifiedBy: "",
    styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } }, children }],
  });
  return new Uint8Array(await Packer.toBuffer(document));
}

/** The letter as a file. Refused while the person's own reason is missing, so a letter with a gap cannot be sent by accident. */
export async function letterResponse(user: { id: string }, id: string, format: string | null): Promise<Response> {
  if (format !== "docx" && format !== "txt") return problem(400, "Choose DOCX or text.");
  const [row] = isId(id) ? await loadPreparations(user.id, { id }) : [];
  if (!row?.coverLetter) return problem(404, "That cover letter no longer exists.");
  if (hasGap(row.coverLetter)) return problem(409, "Write your own reason for applying first.");
  const name = cleanFileName(["Cover letter", row.job.company].filter(Boolean).join(" - "), "docx");
  return format === "docx"
    ? fileResponse(await letterDocx(row.coverLetter), name, TYPES.docx.mime)
    : fileResponse(new TextEncoder().encode(row.coverLetter), name.replace(/\.docx$/, ".txt"), "text/plain; charset=utf-8");
}
