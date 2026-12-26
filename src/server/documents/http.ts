import "server-only";
import { z } from "zod";
import { UserError } from "@/lib/errors";
import { attachment, MAX_FILE_BYTES } from "./inspect";
import { deleteDocument, readDocument, storeDocument } from "./core";

/** The logic behind the document routes. Each takes the signed-in person, so it can be tested without a session. */
type User = { id: string };

/** Room for the multipart wrapping around the file. */
const MAX_BODY_BYTES = MAX_FILE_BYTES + 16 * 1024;
export const isId = (id: string) => z.uuid().safeParse(id).success;
export const problem = (status: number, error: string, extra?: object) => Response.json({ error, ...extra }, { status, headers: { "Cache-Control": "private, no-store" } });

/** Browsers send Origin with every POST and DELETE from a page. A request from another site, or with none, is refused. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host") ?? new URL(request.url).host;
  try {
    return origin !== null && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function fileResponse(bytes: Uint8Array, fileName: string, mimeType: string, headers: Record<string, string> = {}): Response {
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(bytes.length),
      "Content-Disposition": attachment(fileName),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      ...headers,
    },
  });
}

/** Reads at most `limit` bytes, whatever Content-Length says. Null when there is more. */
async function readBody(request: Request, limit: number): Promise<Uint8Array | null> {
  if (Number(request.headers.get("content-length") ?? 0) > limit) return null;
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

export async function uploadResponse(user: User, request: Request): Promise<Response> {
  if (!sameOrigin(request)) return problem(403, "This upload did not come from MasterPrep.");
  const body = await readBody(request, MAX_BODY_BYTES);
  if (!body) return problem(413, "This file is larger than 4 MB. Make it smaller, for example by compressing its pictures, and try again.");
  let file: FormDataEntryValue | null = null;
  try {
    const form = await new Response(new Uint8Array(body), { headers: { "Content-Type": request.headers.get("content-type") ?? "" } }).formData();
    file = form.get("file");
  } catch {
    return problem(400, "The upload was not complete. Try again.");
  }
  if (!file || typeof file === "string") return problem(400, "Choose a DOCX or PDF file.");
  try {
    const stored = await storeDocument(user.id, { fileName: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
    return Response.json(stored, { status: stored.existing ? 200 : 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof UserError) return problem(422, error.message);
    console.error("upload failed", { name: error instanceof Error ? error.name : "unknown" });
    return problem(500, "The file could not be saved, and nothing was kept. Try again.");
  }
}

export async function downloadResponse(user: User, id: string): Promise<Response> {
  if (!isId(id)) return problem(404, "That file no longer exists.");
  try {
    const file = await readDocument(user.id, id);
    return file ? fileResponse(file.bytes, file.fileName, file.mimeType) : problem(404, "That file no longer exists.");
  } catch (error) {
    if (error instanceof UserError) return problem(503, error.message);
    console.error("download failed", { name: error instanceof Error ? error.name : "unknown" });
    return problem(502, "The file could not be fetched from storage. Try again.");
  }
}

export async function deleteResponse(user: User, id: string, request: Request): Promise<Response> {
  if (!sameOrigin(request)) return problem(403, "This request did not come from MasterPrep.");
  if (!isId(id)) return problem(404, "That file no longer exists.");
  try {
    return (await deleteDocument(user.id, id)) ? new Response(null, { status: 204 }) : problem(404, "That file no longer exists.");
  } catch (error) {
    if (error instanceof UserError) return problem(503, error.message);
    console.error("delete failed", { name: error instanceof Error ? error.name : "unknown" });
    return problem(502, "The file could not be deleted completely. Try again.");
  }
}
