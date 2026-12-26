import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Button } from "@/components/ui/button";
import { Exhibit, Notice, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { DocxEditError, listParagraphs, type DocxParagraph } from "@/lib/cv/docx-edit";
import { fileSize, fileType } from "@/lib/cv/labels";
import { ZipError } from "@/lib/cv/zip";
import { formatDate, todayIn } from "@/lib/dates";
import { plural } from "@/lib/utils";
import { factsFromDocument } from "@/server/cv/queries";
import { getOwnedDocument, readDocument, versionsOfDocument } from "@/server/documents/core";
import { isId } from "@/server/documents/http";
import { TYPES } from "@/server/documents/inspect";
import { listConfirmedFacts } from "@/server/facts/queries";
import { DeleteFile } from "../../delete-file";
import { FindFacts } from "./find-facts";
import { ParagraphEditor } from "./paragraph-editor";

const load = cache(async (userId: string, id: string) => (isId(id) ? getOwnedDocument(userId, id) : null));
type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ edited?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const user = await requireUser();
  return { title: (await load(user.id, (await params).id))?.fileName ?? "File" };
}

/** The paragraphs, or a plain reason why they cannot be shown. */
async function paragraphsOf(userId: string, id: string): Promise<DocxParagraph[] | string> {
  try {
    const file = await readDocument(userId, id);
    return file ? listParagraphs(file.bytes) : "The file could not be fetched from storage.";
  } catch (error) {
    if (error instanceof DocxEditError || error instanceof ZipError) return error.message;
    return "The file could not be fetched from storage. Reload the page to try again.";
  }
}

export default async function DocumentPage({ params, searchParams }: Props) {
  const user = await requireUser();
  const document = await load(user.id, (await params).id);
  if (!document) notFound();
  const isDocx = document.mimeType === TYPES.docx.mime;
  const [{ edited }, facts, versions, confirmed, paragraphs] = await Promise.all([
    searchParams,
    factsFromDocument(user.id, document.id),
    versionsOfDocument(user.id, document.id),
    listConfirmedFacts(user.id),
    isDocx ? paragraphsOf(user.id, document.id) : null,
  ]);
  const waiting = facts.filter((f) => f.status === "suggested").length;
  const accepted = facts.filter((f) => f.status === "confirmed").length;
  const title = document.extractionError
    ? "This file is stored, but its text could not be read"
    : waiting > 0
      ? `${plural(waiting, "suggested fact")} from this file ${waiting === 1 ? "waits" : "wait"} for your review`
      : accepted > 0
        ? `${plural(accepted, "confirmed fact")} ${accepted === 1 ? "comes" : "come"} from this file`
        : "This file has not given you any career facts yet";

  return (
    <>
      <PageHeader
        title={title}
        lead={
          <span className="break-words">
            {document.fileName}
            <span className="block text-sm">
              {[fileType(document.mimeType), fileSize(document.sizeBytes), document.pageCount && plural(document.pageCount, "page"), `added ${formatDate(todayIn(user.profile.timeZone, document.createdAt))}`]
                .filter(Boolean)
                .join(", ")}
            </span>
          </span>
        }
        actions={
          <>
            <Button asChild variant="secondary">
              <a href={`/api/documents/${document.id}`} download>
                Download
              </a>
            </Button>
            <DeleteFile id={document.id} name={document.fileName} usedBy={versions.map((v) => v.name)} goTo="/cv" />
          </>
        }
      />
      {edited && <Notice tone="success" title="Saved as a new file">The file you started from is unchanged. Download this one to see how it looks in Word.</Notice>}

      <Exhibit title="Career facts in this file" source={facts.length ? `${plural(facts.length, "fact")} found in this file by fixed rules, without AI` : undefined}>
        <div className="flex flex-col items-start gap-3">
          {document.extractionError ? (
            <Notice tone="warning" className="w-full">
              {document.extractionError}{" "}
              <Link href="/profile" className="font-semibold underline">
                Add facts by hand
              </Link>
            </Notice>
          ) : (
            <>
              <p className="max-w-prose text-sm text-text-muted">
                Fixed rules read the headings, entries and dates, and suggest only what they are sure of. A CV here can use a fact only after you confirm it.
              </p>
              {waiting > 0 && (
                <Button asChild>
                  <Link href="/profile">Review {plural(waiting, "suggested fact")}</Link>
                </Button>
              )}
              <FindFacts id={document.id} again={facts.length > 0} />
            </>
          )}
        </div>
      </Exhibit>

      {typeof paragraphs === "string" && <Notice tone="warning">{paragraphs}</Notice>}
      {Array.isArray(paragraphs) && paragraphs.length > 0 && (
        <ParagraphEditor key={document.id} id={document.id} paragraphs={paragraphs} factTexts={confirmed.map((f) => [f.title, f.organization, f.startDate, f.endDate, f.detail].join(". "))} />
      )}
      {!isDocx && document.extractedText && (
        <Exhibit title="Text we read from the PDF" source="this file. A PDF cannot be edited here, so upload the Word version for that">
          <p className="max-h-96 overflow-y-auto text-sm break-words whitespace-pre-wrap">{document.extractedText}</p>
        </Exhibit>
      )}
    </>
  );
}
