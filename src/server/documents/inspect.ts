import "server-only";
import { UserError } from "@/lib/errors";
import { hasEntry, openZip, readEntry, ZipError } from "@/lib/cv/zip";

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const TYPES = {
  pdf: { mime: "application/pdf", extension: "pdf" },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx" },
} as const;
export type FileType = keyof typeof TYPES;

const WRONG_TYPE = "Only DOCX and PDF files can be uploaded. This file is something else, whatever its name says.";

/** Decides the type from the content. The name and the type the browser declares are not evidence. */
export function detectType(bytes: Uint8Array): FileType {
  const head = Buffer.from(bytes.subarray(0, 8)).toString("latin1");
  if (head.startsWith("%PDF-")) return "pdf";
  if (head.startsWith("\xD0\xCF\x11\xE0")) throw new UserError("This is an older Word file, or a Word file with a password. Save it as DOCX without a password and upload it again.");
  if (!head.startsWith("PK\x03\x04")) throw new UserError(WRONG_TYPE);
  try {
    const zip = openZip(bytes);
    if (!hasEntry(zip, "[Content_Types].xml") || !hasEntry(zip, "word/document.xml")) throw new UserError(WRONG_TYPE);
    const macros = "This Word file contains macros. Save it as a plain DOCX without macros and upload it again.";
    if (zip.entries.some((e) => /(?:^|\/)vba(?:Project|Data)/i.test(e.name))) throw new UserError(macros);
    if (/macroEnabled|vbaProject/i.test(readEntry(zip, "[Content_Types].xml").toString("utf8"))) throw new UserError(macros);
    for (const { name } of zip.entries) {
      // Unpacks each part within its declared size, so later readers cannot be handed more than was checked.
      const data = readEntry(zip, name);
      if (/\.(?:xml|rels)$/i.test(name) && /<!(?:DOCTYPE|ENTITY)/i.test(data.toString("latin1"))) throw new ZipError("The file is damaged.");
    }
    return "docx";
  } catch (error) {
    if (error instanceof ZipError) throw new UserError(`This Word file could not be accepted. ${error.message} Open it in Word, save it again as DOCX, and try once more.`);
    throw error;
  }
}

/** A plain name for display and download, always with the extension of the real type. */
export function cleanFileName(name: string, type: FileType): string {
  const base = name
    .normalize("NFC")
    .replace(/^.*[\\/]/s, "")
    .replace(/[\p{Cc}\p{Cf}\p{Cs}<>:"|?*]/gu, " ")
    .replace(/\.(?:docx?|pdf)$/i, "")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "");
  const { extension } = TYPES[type];
  return `${[...(base || "Document")].slice(0, 120).join("").trim()}.${extension}`;
}

/** An attachment header that works for names in any alphabet. */
export function attachment(fileName: string): string {
  const ascii = fileName.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/["\\%]/g, "").trim() || "document";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}
