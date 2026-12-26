import "server-only";
import { createHash } from "node:crypto";
import { and, eq, inArray, sql } from "drizzle-orm";
import { careerFacts, cvVersions, db, jobs } from "@/db";
import { runAI } from "@/lib/ai";
import { blankContent, cleanContent, contentFactIds, contentFromFacts, copyContent, filterFactLinks } from "@/lib/cv/content";
import { DocxEditError, editParagraphs, type ParagraphEdit } from "@/lib/cv/docx-edit";
import { factKey, factsFromText } from "@/lib/cv/facts-from-text";
import type { CreateVersionInput, SaveVersionInput } from "@/lib/cv/schemas";
import { allBullets, reviewEdits, type Suggestion } from "@/lib/cv/suggestions";
import { ZipError } from "@/lib/cv/zip";
import { todayIn } from "@/lib/dates";
import type { CvContent } from "@/lib/domain/cv";
import { UserError } from "@/lib/errors";
import { getOwnedDocument, readDocument, storeDocument } from "@/server/documents/core";
import { TYPES } from "@/server/documents/inspect";
import { listConfirmedFacts } from "@/server/facts/queries";
import { getOwnedVersion, toFactInput, truthJob } from "./queries";

export type CvUser = { id: string; timeZone: string; fullName: string; email: string };

const GONE = "That CV version no longer exists.";

async function requireJob(userId: string, jobId: string | null) {
  if (!jobId) return;
  const [job] = await db()
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.userId, userId)));
  if (!job) throw new UserError("That job no longer exists.");
}

export async function createVersion(user: CvUser, input: CreateVersionInput): Promise<string> {
  await requireJob(user.id, input.jobId);
  const base = { userId: user.id, name: input.name, jobId: input.jobId };
  const person = { fullName: user.fullName, contactLine: user.email };
  let values: typeof cvVersions.$inferInsert;
  if (input.start === "copy") {
    const source = input.sourceId ? await getOwnedVersion(user.id, input.sourceId) : null;
    if (!source) throw new UserError(GONE);
    values = { ...base, parentId: source.id, documentId: source.documentId, content: source.content && copyContent(source.content), isSample: source.isSample };
  } else if (input.start === "file") {
    const document = input.sourceId ? await getOwnedDocument(user.id, input.sourceId) : null;
    if (!document) throw new UserError("That file no longer exists.");
    values = { ...base, documentId: document.id };
  } else if (input.start === "facts") {
    const facts = await listConfirmedFacts(user.id);
    if (facts.length === 0) throw new UserError("You have no confirmed career facts yet. Confirm some on the Career facts page, or start from a blank CV.");
    values = { ...base, content: contentFromFacts(person, facts, todayIn(user.timeZone)) };
  } else {
    values = { ...base, content: blankContent(person.fullName, person.contactLine) };
  }
  const [row] = await db().insert(cvVersions).values(values).returning({ id: cvVersions.id });
  return row!.id;
}

/**
 * Saves only if nobody saved since the page loaded. Links to facts that are not the person's are dropped,
 * so a deleted fact shows up as a line without a source instead of blocking the save.
 */
export async function saveVersion(user: { id: string }, input: SaveVersionInput): Promise<{ updatedAt: string; content: CvContent | null }> {
  const [current] = await Promise.all([getOwnedVersion(user.id, input.id), requireJob(user.id, input.jobId)]);
  if (!current) throw new UserError(GONE);
  if ((current.content === null) !== (input.content === null)) throw new UserError("This version has changed. Reload the page to see the latest.");
  let content = input.content && cleanContent(input.content);
  if (content) {
    const ids = contentFactIds(content);
    const owned = ids.length
      ? await db()
          .select({ id: careerFacts.id })
          .from(careerFacts)
          .where(and(eq(careerFacts.userId, user.id), inArray(careerFacts.id, ids)))
      : [];
    const mine = new Set(owned.map((f) => f.id));
    content = filterFactLinks(content, (id) => mine.has(id));
  }
  // Always later than the version it replaces, even within one millisecond or with an uneven clock.
  const updatedAt = new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1));
  const saved = await db()
    .update(cvVersions)
    .set({ name: input.name, jobId: input.jobId, content, updatedAt })
    .where(
      and(
        eq(cvVersions.id, input.id),
        eq(cvVersions.userId, user.id),
        // The browser keeps milliseconds and the database microseconds.
        sql`date_trunc('milliseconds', ${cvVersions.updatedAt}) = ${input.updatedAt}::timestamptz`,
      ),
    )
    .returning({ id: cvVersions.id });
  if (saved.length === 0) {
    throw new UserError("This CV was changed somewhere else after you opened it, so your changes were not saved over it. Copy anything you need, then reload the page.");
  }
  return { updatedAt: updatedAt.toISOString(), content };
}

export async function deleteVersion(user: { id: string }, id: string) {
  const gone = await db()
    .delete(cvVersions)
    .where(and(eq(cvVersions.id, id), eq(cvVersions.userId, user.id)))
    .returning({ id: cvVersions.id });
  if (gone.length === 0) throw new UserError(GONE);
}

/** The same fact from the same person always gets the same id, so running twice, even at once, adds nothing. */
function factId(userId: string, key: string): string {
  const h = createHash("sha256").update(`${userId}\n${key}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** Adds what the rules find as suggestions. Only the person can confirm them. */
export async function suggestFacts(user: { id: string }, documentId: string): Promise<{ added: number; known: number }> {
  const document = await getOwnedDocument(user.id, documentId);
  if (!document) throw new UserError("That file no longer exists.");
  if (!document.extractedText) throw new UserError(document.extractionError ?? "This file has no text to read.");
  const [found, existing] = [
    factsFromText(document.extractedText),
    await db()
      .select({ kind: careerFacts.kind, title: careerFacts.title, organization: careerFacts.organization, startDate: careerFacts.startDate })
      .from(careerFacts)
      .where(eq(careerFacts.userId, user.id)),
  ];
  const have = new Set(existing.map(factKey));
  const fresh = found.filter((f) => !have.has(factKey(f)));
  if (fresh.length === 0) return { added: 0, known: found.length };
  const added = await db()
    .insert(careerFacts)
    .values(fresh.map((f) => ({ ...f, id: factId(user.id, factKey(f)), userId: user.id, status: "suggested" as const, sourceDocumentId: documentId })))
    .onConflictDoNothing()
    .returning({ id: careerFacts.id });
  return { added: added.length, known: found.length - added.length };
}

/** Saves the result as a new document. The original stays as it is. */
export async function editDocument(user: { id: string }, documentId: string, edits: ParagraphEdit[]): Promise<{ id: string; changed: number }> {
  const file = await readDocument(user.id, documentId);
  if (!file) throw new UserError("That file no longer exists.");
  if (file.mimeType !== TYPES.docx.mime) throw new UserError("Only DOCX files can be edited here.");
  try {
    const { bytes, changed } = editParagraphs(file.bytes, edits);
    const base = file.fileName.replace(/\.docx$/i, "").replace(/ \(edited\)$/, "");
    const { id } = await storeDocument(user.id, { fileName: `${base} (edited).docx`, bytes });
    return { id, changed };
  } catch (error) {
    if (error instanceof DocxEditError || error instanceof ZipError) throw new UserError(error.message);
    throw error;
  }
}

export type SuggestResult = { status: "ok"; model: string; suggestions: Suggestion[]; withheld: number } | { status: "unconfigured" | "limited" | "failed"; message: string };

export async function suggestEdits(user: { id: string; timeZone: string }, versionId: string, content: CvContent): Promise<SuggestResult> {
  const version = await getOwnedVersion(user.id, versionId);
  if (!version) throw new UserError(GONE);
  const [confirmed, job] = await Promise.all([listConfirmedFacts(user.id), truthJob(user.id, version.jobId)]);
  const facts = confirmed.map(toFactInput);
  const byId = new Map(facts.map((f) => [f.id, f]));
  // Only lines that already rest on confirmed facts, and only the facts those lines use.
  const bullets = allBullets(content).filter((b) => b.text.trim() && b.factIds.length > 0 && b.factIds.every((id) => byId.has(id)));
  if (bullets.length === 0) throw new UserError("Link your lines to confirmed facts first. Suggestions only use lines that have a source.");
  const used = [...new Set(bullets.flatMap((b) => b.factIds))].map((id) => byId.get(id)!);
  const result = await runAI(user.id, "suggest_cv_edits", (ai) => ai.suggestCvEdits({ bullets, facts: used, jobDescription: (job?.description ?? "").slice(0, 20_000) }));
  if (result.status !== "ok") return { status: result.status, message: result.message };
  return { status: "ok", model: result.model, ...reviewEdits(result.data.edits, { content, facts, job, today: todayIn(user.timeZone) }) };
}
