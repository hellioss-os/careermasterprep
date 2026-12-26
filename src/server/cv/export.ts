import "server-only";
import { blocksOf } from "@/lib/cv/blocks";
import { fitBlocks, printedLines, unprintable } from "@/lib/cv/page";
import { blocks, checkTruth } from "@/lib/cv/truth";
import { todayIn } from "@/lib/dates";
import type { CvContent, TruthIssue } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { UserError } from "@/lib/errors";
import { docxText, pdfText } from "@/server/documents/extract";
import { fileResponse, isId, problem } from "@/server/documents/http";
import { cleanFileName, TYPES } from "@/server/documents/inspect";
import { listConfirmedFacts } from "@/server/facts/queries";
import { renderDocx } from "./export-docx";
import { renderPdf } from "./export-pdf";
import { getOwnedVersion, truthJob } from "./queries";

export type ExportFormat = "docx" | "pdf";
type ExportUser = { id: string; timeZone: string };

const bare = (s: string) => s.normalize("NFKC").replace(/[\s\u00ad\u200b-]/g, "");

/** Lines of the CV that the finished file does not contain, looking past line breaks. */
export function lostLines(content: CvContent, extracted: string, template: CvTemplate = "standard"): string[] {
  const text = bare(extracted);
  let from = 0;
  return printedLines(content, template).filter((line) => {
    const wanted = bare(line);
    // In order, so a line cannot be excused by the same words elsewhere on the page.
    const at = text.indexOf(wanted, from);
    if (at < 0) return true;
    from = at + wanted.length;
    return false;
  });
}

export async function renderCv(content: CvContent, format: ExportFormat, template: CvTemplate = "standard"): Promise<{ bytes: Uint8Array; pageCount: number | null }> {
  const printed = printedLines(content, template);
  if (printed.length === 0) throw new UserError("This CV is empty, so there is nothing to export yet.");
  if (format === "pdf") {
    const missing = unprintable(printed.join(""));
    if (missing.length) throw new UserError(`The PDF font cannot show ${missing.slice(0, 8).map((c) => `“${c}”`).join(", ")}. Export as DOCX instead, or change those characters.`);
  }
  const blocks = blocksOf(content, template);
  const fit = fitBlocks(blocks, template);
  if (fit.over) {
    throw new UserError(`This CV does not fit on ${fit.allowed === 1 ? "one page" : `${fit.allowed} pages`}, even with the tightest spacing. Open the preview to see which lines to leave out, or choose another layout.`);
  }
  const bytes = format === "pdf" ? await renderPdf(fit, template, content.fullName) : await renderDocx(blocks, template, fit.setting, content.fullName);
  // Read the finished file back the way an applicant system would, and refuse to hand over one that lost text.
  const { text, pageCount } = format === "pdf" ? await pdfText(bytes) : { text: await docxText(bytes), pageCount: null };
  const lost = lostLines(content, text, template);
  if (lost.length) {
    throw new UserError(`${lost.length === 1 ? "One line" : `${lost.length} lines`} did not come through in the ${format.toUpperCase()}, so it was not handed over. First one: “${lost[0]!.slice(0, 80)}”.`);
  }
  return { bytes, pageCount };
}

/** `GET /api/cv/[id]/export`. Nothing leaves while the truth check blocks. */
export async function exportResponse(user: ExportUser, id: string, format: string | null): Promise<Response> {
  if (format !== "docx" && format !== "pdf") return problem(400, "Choose DOCX or PDF.");
  const version = isId(id) ? await getOwnedVersion(user.id, id) : null;
  if (!version) return problem(404, "That CV version no longer exists.");
  if (!version.content) return problem(409, "This version is an uploaded file. Download the file itself.");
  const [facts, job] = await Promise.all([listConfirmedFacts(user.id), truthJob(user.id, version.jobId)]);
  const blocking: TruthIssue[] = blocks(checkTruth({ content: version.content, facts, job, today: todayIn(user.timeZone) }));
  if (blocking.length) {
    return problem(422, `${blocking.length === 1 ? "One problem has" : `${blocking.length} problems have`} to be fixed before this CV can be exported.`, { issues: blocking });
  }
  try {
    const { bytes, pageCount } = await renderCv(version.content, format, version.template);
    const name = [version.content.fullName, version.name].filter(Boolean).join(" - ");
    return fileResponse(bytes, cleanFileName(name || "CV", format), TYPES[format].mime, pageCount === null ? {} : { "X-Page-Count": String(pageCount) });
  } catch (error) {
    if (error instanceof UserError) return problem(422, error.message);
    console.error("export failed", { name: error instanceof Error ? error.name : "unknown", format });
    return problem(500, "The file could not be made. Try again.");
  }
}
