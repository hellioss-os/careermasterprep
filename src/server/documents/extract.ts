import "server-only";
import mammoth from "mammoth";
import { extractTextItems } from "unpdf";
import type { FileType } from "./inspect";

const MAX_TEXT = 200_000;
const TIMEOUT_MS = 20_000;

export type Extraction = { text: string | null; pageCount: number | null; error: string | null };

const tidy = (s: string) =>
  s
    .slice(0, 2 * MAX_TEXT)
    .replace(/\r\n?/g, "\n")
    .replace(/[^\t\n\P{Cc}]|\p{Cs}/gu, "")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** mammoth writes a small, fixed set of tags. Lists keep a bullet, and cells in a row are split by tabs. */
function htmlToText(html: string): string {
  const entities: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
  return html
    .replace(/<\/p>(?=<\/t[dh]>)/g, "")
    .replace(/<\/t[dh]>(?=<t[dh])/g, "\t")
    .replace(/<li>/g, "\n• ")
    .replace(/<br ?\/?>|<\/(?:p|h[1-6]|li|tr)>/g, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:amp|lt|gt|quot|#39);/g, (e) => entities[e]!);
}

export async function docxText(bytes: Uint8Array): Promise<string> {
  const { value } = await mammoth.convertToHtml({ buffer: Buffer.from(bytes) }, { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) });
  return tidy(htmlToText(value));
}

export async function pdfText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }> {
  // The PDF reader takes over the buffer it is given, so it gets a copy.
  const { totalPages, items } = await extractTextItems(new Uint8Array(bytes));
  const pages = items.map((page) => {
    let out = "";
    let last: (typeof page)[number] | null = null;
    for (const item of page) {
      if (last && !last.hasEOL && item.str.trim()) {
        const size = Math.max(item.fontSize, last.fontSize, 1);
        const gap = item.x - (last.x + last.width);
        if (Math.abs(item.y - last.y) > size * 0.6) out = `${out.trimEnd()}\n`;
        // A wide gap on one line is how a PDF shows a tab, for example before the dates.
        else if (gap > size * 1.5) out = `${out.trimEnd()}\t`;
      }
      out += item.str.trim() ? item.str : last && item.width > last.fontSize * 1.5 ? "\t" : item.str;
      if (item.hasEOL) out += "\n";
      if (item.str.trim() || item.hasEOL) last = item;
    }
    return out;
  });
  return { text: tidy(pages.join("\n")), pageCount: totalPages };
}

/** Never throws: a file that cannot be read is still kept, with the reason. */
export async function extract(type: FileType, bytes: Uint8Array): Promise<Extraction> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
  });
  try {
    const { text, pageCount } = await Promise.race([type === "pdf" ? pdfText(bytes) : docxText(bytes).then((text) => ({ text, pageCount: null })), timeout]);
    if (!text) {
      return { text: null, pageCount, error: type === "pdf" ? "No text was found. The PDF may be a scan or an image. Upload a version made from Word, or add your facts by hand." : "No text was found in this file." };
    }
    return { text: text.slice(0, MAX_TEXT), pageCount, error: null };
  } catch (error) {
    const locked = error instanceof Error && error.name === "PasswordException";
    return {
      text: null,
      pageCount: null,
      error: locked ? "The PDF has a password, so its text could not be read. The file is kept as it is." : "The text could not be read. The file is kept as it is and you can still download it.",
    };
  } finally {
    clearTimeout(timer);
  }
}
