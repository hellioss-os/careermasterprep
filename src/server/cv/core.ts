import "server-only";
import { createHash } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { careerFacts, cvRevisions, cvVersions, db, documents, jobs } from "@/db";
import { runAI } from "@/lib/ai";
import { blankContent, cleanContent, contentFactIds, contentFromFacts, copyContent, filterFactLinks, LIMITS, linesOf } from "@/lib/cv/content";
import { DocxEditError, editParagraphs, type ParagraphEdit } from "@/lib/cv/docx-edit";
import { factKey, factsFromText } from "@/lib/cv/facts-from-text";
import { startingHeader } from "@/lib/cv/header";
import type { CreateVersionInput, SaveVersionInput } from "@/lib/cv/schemas";
import { plainText } from "@/lib/cv/text";
import { allBullets, reviewEdits, type Suggestion } from "@/lib/cv/suggestions";
import { ZipError } from "@/lib/cv/zip";
import { todayIn } from "@/lib/dates";
import type { CvContent } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { UserError } from "@/lib/errors";
import { plural } from "@/lib/utils";
import { getOwnedDocument, readDocument, storeDocument } from "@/server/documents/core";
import { TYPES } from "@/server/documents/inspect";
import { listConfirmedFacts } from "@/server/facts/queries";
import { getOwnedVersion, toFactInput, truthJob } from "./queries";

export type CvUser = { id: string; timeZone: string; fullName: string; email: string };

const GONE = "That CV version no longer exists.";

/** A new version and the first entry of its history, saved together. */
export async function insertVersion(values: Omit<typeof cvVersions.$inferInsert, "id">, reason: string): Promise<string> {
  const id = crypto.randomUUID();
  const version = db().insert(cvVersions).values({ ...values, id });
  if (!values.content) await version;
  else await db().batch([version, db().insert(cvRevisions).values({ userId: values.userId, cvVersionId: id, content: values.content, template: values.template ?? "standard", reason })]);
  return id;
}

async function requireJob(userId: string, jobId: string | null) {
  if (!jobId) return;
  const [job] = await db()
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.userId, userId)));
  if (!job) throw new UserError("That job no longer exists.");
}

/** The text of the CV the person uploaded last, or null. */
export async function uploadedText(userId: string): Promise<string | null> {
  const [row] = await db()
    .select({ text: documents.extractedText })
    .from(documents)
    .where(and(eq(documents.userId, userId), isNotNull(documents.extractedText)))
    .orderBy(desc(documents.createdAt))
    .limit(1);
  return row?.text ?? null;
}

export async function createVersion(user: CvUser, input: CreateVersionInput): Promise<string> {
  await requireJob(user.id, input.jobId);
  const base = { userId: user.id, name: input.name, jobId: input.jobId, template: input.template ?? "standard" };
  const person = { fullName: user.fullName, contactLine: user.email };
  let values: Omit<typeof cvVersions.$inferInsert, "id">;
  let reason = "Started blank";
  if (input.start === "copy") {
    const source = input.sourceId ? await getOwnedVersion(user.id, input.sourceId) : null;
    if (!source) throw new UserError(GONE);
    reason = `Copied from ${source.name}`;
    values = { ...base, template: input.template ?? source.template, parentId: source.id, documentId: source.documentId, content: source.content && copyContent(source.content), isSample: source.isSample };
  } else if (input.start === "file") {
    const document = input.sourceId ? await getOwnedDocument(user.id, input.sourceId) : null;
    if (!document) throw new UserError("That file no longer exists.");
    values = { ...base, documentId: document.id };
  } else if (input.start === "facts") {
    const facts = await listConfirmedFacts(user.id);
    if (facts.length === 0) throw new UserError("You have no confirmed career facts yet. Confirm some on the Career facts page, or start from a blank CV.");
    reason = "Made from your confirmed facts";
    const today = todayIn(user.timeZone);
    const { contactLine, summary, leftOut } = startingHeader({ person: user, previous: null, uploaded: await uploadedText(user.id), facts, today });
    values = { ...base, content: { ...contentFromFacts({ ...person, contactLine }, facts, today), summary } };
    const cut = facts.reduce((n, f) => n + Math.max(0, linesOf(f.detail).length - LIMITS.bullets), 0);
    if (cut) reason += `. ${plural(cut, "line")} left out, because an entry holds at most ${LIMITS.bullets}`;
    if (leftOut.length) reason += `. ${plural(leftOut.length, "sentence")} of your uploaded summary left out, because your confirmed facts do not say the same`;
  } else {
    values = { ...base, content: blankContent(person.fullName, person.contactLine) };
  }
  return insertVersion(values, reason);
}

/** Links to facts that are not the person's are dropped, so a deleted fact shows up as a line without a source. */
async function withOwnFacts(userId: string, content: CvContent): Promise<CvContent> {
  const ids = contentFactIds(content);
  const owned = ids.length
    ? await db()
        .select({ id: careerFacts.id })
        .from(careerFacts)
        .where(and(eq(careerFacts.userId, userId), inArray(careerFacts.id, ids)))
    : [];
  const mine = new Set(owned.map((f) => f.id));
  return filterFactLinks(content, (id) => mine.has(id));
}

type Saved = { updatedAt: string; content: CvContent | null; template: CvTemplate };

/** Writes the version and its history in one statement, and only if nobody saved since the page loaded. */
async function write(userId: string, current: typeof cvVersions.$inferSelect, next: { name: string; jobId: string | null; content: CvContent | null; template: CvTemplate; openedAt: string; reason: string }): Promise<Saved> {
  // Always later than the version it replaces, even within one millisecond or with an uneven clock.
  const updatedAt = new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1));
  const content = next.content && JSON.stringify(next.content);
  const saved = await db().execute(sql`
    with saved as (
      update ${cvVersions}
      set name = ${next.name}, job_id = ${next.jobId}::uuid, content = ${content}::jsonb, template = ${next.template}, updated_at = ${updatedAt.toISOString()}::timestamptz
      -- The browser keeps milliseconds and the database microseconds.
      where id = ${current.id}::uuid and user_id = ${userId}::uuid and date_trunc('milliseconds', updated_at) = ${next.openedAt}::timestamptz
      returning id
    ),
    -- A version from before there was a history keeps the state it had.
    earlier as (
      insert into ${cvRevisions} (user_id, cv_version_id, content, template, reason, created_at)
      select ${userId}::uuid, saved.id, ${JSON.stringify(current.content)}::jsonb, ${current.template}, 'Before the history began', ${current.updatedAt.toISOString()}::timestamptz
      from saved
      where ${current.content !== null} and not exists (select 1 from ${cvRevisions} r where r.cv_version_id = saved.id)
    ),
    history as (
      insert into ${cvRevisions} (user_id, cv_version_id, content, template, reason, created_at)
      select ${userId}::uuid, saved.id, ${content}::jsonb, ${next.template}, ${next.reason}, ${updatedAt.toISOString()}::timestamptz
      from saved
      where ${content !== null}
    )
    select id from saved
  `);
  if (saved.rows.length === 0) {
    throw new UserError("This CV was changed somewhere else after you opened it, so your changes were not saved over it. Copy anything you need, then reload the page.");
  }
  return { updatedAt: updatedAt.toISOString(), content: next.content, template: next.template };
}

export async function saveVersion(user: { id: string }, input: SaveVersionInput): Promise<Saved> {
  const [current] = await Promise.all([getOwnedVersion(user.id, input.id), requireJob(user.id, input.jobId)]);
  if (!current) throw new UserError(GONE);
  if ((current.content === null) !== (input.content === null)) throw new UserError("This version has changed. Reload the page to see the latest.");
  const content = input.content && (await withOwnFacts(user.id, cleanContent(input.content)));
  return write(user.id, current, { name: input.name, jobId: input.jobId, content, template: input.template ?? current.template, openedAt: input.updatedAt, reason: "Saved" });
}

/** The history without the contents, newest first. */
export const listRevisions = (userId: string, versionId: string) =>
  db()
    .select({ id: cvRevisions.id, reason: cvRevisions.reason, template: cvRevisions.template, createdAt: cvRevisions.createdAt })
    .from(cvRevisions)
    .where(and(eq(cvRevisions.cvVersionId, versionId), eq(cvRevisions.userId, userId)))
    .orderBy(desc(cvRevisions.createdAt))
    .limit(100);

export async function getRevision(user: { id: string }, versionId: string, revisionId: string) {
  const [row] = await db()
    .select({ content: cvRevisions.content, template: cvRevisions.template, createdAt: cvRevisions.createdAt })
    .from(cvRevisions)
    .where(and(eq(cvRevisions.id, revisionId), eq(cvRevisions.cvVersionId, versionId), eq(cvRevisions.userId, user.id)));
  if (!row) throw new UserError("That earlier version no longer exists.");
  return row;
}

/** Brings an earlier state back as a new entry, so nothing that came after it is lost. */
export async function restoreRevision(user: { id: string }, input: { id: string; revisionId: string; updatedAt: string }): Promise<Saved> {
  const [current, revision] = await Promise.all([getOwnedVersion(user.id, input.id), getRevision(user, input.id, input.revisionId)]);
  if (!current) throw new UserError(GONE);
  const content = await withOwnFacts(user.id, revision.content);
  return write(user.id, current, { name: current.name, jobId: current.jobId, content, template: revision.template, openedAt: input.updatedAt, reason: `Restored from ${revision.createdAt.toISOString()}` });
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
  const bullets = allBullets(content).map((b) => ({ ...b, text: plainText(b.text) })).filter((b) => b.text.trim() && b.factIds.length > 0 && b.factIds.every((id) => byId.has(id)));
  if (bullets.length === 0) throw new UserError("Link your lines to confirmed facts first. Suggestions only use lines that have a source.");
  const used = [...new Set(bullets.flatMap((b) => b.factIds))].map((id) => byId.get(id)!);
  const result = await runAI(user.id, "suggest_cv_edits", (ai) => ai.suggestCvEdits({ bullets, facts: used, jobDescription: (job?.description ?? "").slice(0, 20_000) }));
  if (result.status !== "ok") return { status: result.status, message: result.message };
  return { status: "ok", model: result.model, ...reviewEdits(result.data.edits, { content, facts, job, today: todayIn(user.timeZone) }) };
}
