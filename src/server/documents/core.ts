import "server-only";
import { createHash } from "node:crypto";
import { and, count, desc, eq } from "drizzle-orm";
import { cvVersions, db, documents } from "@/db";
import { UserError } from "@/lib/errors";
import { deleteObject, documentKey, getObject, putObject } from "@/lib/storage";
import { extract } from "./extract";
import { cleanFileName, detectType, MAX_FILE_BYTES, TYPES } from "./inspect";

export const MAX_DOCUMENTS = 100;

/** What a page may show. The storage key is left out on purpose. */
const shown = {
  id: documents.id,
  fileName: documents.fileName,
  mimeType: documents.mimeType,
  sizeBytes: documents.sizeBytes,
  pageCount: documents.pageCount,
  extractionError: documents.extractionError,
  createdAt: documents.createdAt,
};

export const listDocuments = (userId: string) => db().select(shown).from(documents).where(eq(documents.userId, userId)).orderBy(desc(documents.createdAt));
export type DocumentRow = Awaited<ReturnType<typeof listDocuments>>[number];

export async function getOwnedDocument(userId: string, id: string) {
  const [row] = await db()
    .select({ ...shown, extractedText: documents.extractedText })
    .from(documents)
    .where(and(eq(documents.id, id), eq(documents.userId, userId)));
  return row ?? null;
}

const findByHash = async (userId: string, sha256: string) => {
  const [row] = await db()
    .select({ id: documents.id, fileName: documents.fileName })
    .from(documents)
    .where(and(eq(documents.userId, userId), eq(documents.sha256, sha256)));
  return row ?? null;
};

/** Checks, stores and reads a file. The same content again gives back the document that is already there. */
export async function storeDocument(userId: string, input: { fileName: string; bytes: Uint8Array }): Promise<{ id: string; fileName: string; existing: boolean }> {
  const { bytes } = input;
  if (bytes.length === 0) throw new UserError("This file is empty.");
  if (bytes.length > MAX_FILE_BYTES) throw new UserError("This file is larger than 4 MB. Make it smaller, for example by compressing its pictures, and try again.");
  const type = detectType(bytes);
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  const [same, [total]] = await Promise.all([findByHash(userId, sha256), db().select({ n: count() }).from(documents).where(eq(documents.userId, userId))]);
  if (same) return { ...same, existing: true };
  if ((total?.n ?? 0) >= MAX_DOCUMENTS) throw new UserError(`You have ${MAX_DOCUMENTS} files, which is the limit. Delete one you no longer need first.`);

  const id = crypto.randomUUID();
  const key = documentKey(userId, id);
  const fileName = cleanFileName(input.fileName, type);
  const { text, pageCount, error } = await extract(type, bytes);
  await putObject(key, bytes, TYPES[type].mime);
  try {
    const inserted = await db()
      .insert(documents)
      .values({ id, userId, fileName, mimeType: TYPES[type].mime, sizeBytes: bytes.length, sha256, storageKey: key, extractedText: text, pageCount, extractionError: error })
      .onConflictDoNothing({ target: [documents.userId, documents.sha256] })
      .returning({ id: documents.id });
    if (inserted.length) return { id, fileName, existing: false };
  } catch (failure) {
    await deleteObject(key).catch(() => console.error("orphaned upload could not be removed"));
    throw failure;
  }
  // The same file was uploaded twice at once and the other one won.
  await deleteObject(key);
  const winner = await findByHash(userId, sha256);
  if (!winner) throw new UserError("The file could not be saved. Try again.");
  return { ...winner, existing: true };
}

export async function readDocument(userId: string, id: string) {
  const [row] = await db()
    .select({ fileName: documents.fileName, mimeType: documents.mimeType, storageKey: documents.storageKey })
    .from(documents)
    .where(and(eq(documents.id, id), eq(documents.userId, userId)));
  if (!row) return null;
  return { fileName: row.fileName, mimeType: row.mimeType, bytes: await getObject(row.storageKey) };
}

/** Removes the file first. If that fails nothing has changed, and a second try is safe. */
export async function deleteDocument(userId: string, id: string): Promise<boolean> {
  const mine = and(eq(documents.id, id), eq(documents.userId, userId));
  const [row] = await db().select({ storageKey: documents.storageKey }).from(documents).where(mine);
  if (!row) return false;
  await deleteObject(row.storageKey);
  await db().delete(documents).where(mine);
  return true;
}

/** CV versions that are this uploaded file. */
export const versionsOfDocument = (userId: string, documentId: string) =>
  db()
    .select({ id: cvVersions.id, name: cvVersions.name })
    .from(cvVersions)
    .where(and(eq(cvVersions.documentId, documentId), eq(cvVersions.userId, userId)));
