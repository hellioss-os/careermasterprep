import { and, eq } from "drizzle-orm";
import { Document, Packer, Paragraph } from "docx";
import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { careerFacts, db, documents } from "@/db";
import * as storage from "@/lib/storage";
import { editDocument, suggestFacts } from "@/server/cv/core";
import { deleteDocument, getOwnedDocument, listDocuments, readDocument, storeDocument } from "@/server/documents/core";
import { deleteResponse, downloadResponse, uploadResponse } from "@/server/documents/http";
import { attachment, cleanFileName, detectType } from "@/server/documents/inspect";
import { renderCv } from "@/server/cv/export";
import { createTestUser, describeDb } from "./helpers";

const docx = async (...lines: string[]) => new Uint8Array(await Packer.toBuffer(new Document({ sections: [{ children: lines.map((l) => (l.startsWith("* ") ? new Paragraph({ text: l.slice(2), bullet: { level: 0 } }) : new Paragraph(l))) }] })));
const HOST = "app.example.com";
const upload = (bytes: Uint8Array, name: string, headers: Record<string, string> = {}) => {
  const body = new FormData();
  body.set("file", new File([new Uint8Array(bytes)], name, { type: "application/pdf" }));
  return new Request(`https://${HOST}/api/documents`, { method: "POST", body, headers: { host: HOST, origin: `https://${HOST}`, ...headers } });
};

describe("deciding the type", () => {
  const zipOf = async (files: Record<string, string>) => {
    const zip = new JSZip();
    for (const [name, content] of Object.entries(files)) zip.file(name, content);
    return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
  };
  it("goes by content", async () => {
    expect(detectType(await docx("x"))).toBe("docx");
    expect(detectType(new TextEncoder().encode("%PDF-1.7\n"))).toBe("pdf");
    expect(() => detectType(new TextEncoder().encode("<html>"))).toThrow("Only DOCX and PDF");
  });
  it("refuses other zips, macros, old Word files and entity tricks", async () => {
    const real = { "[Content_Types].xml": "<Types/>", "word/document.xml": "<a/>" };
    await expect(zipOf({ "xl/workbook.xml": "x" }).then(detectType)).rejects.toThrow("Only DOCX and PDF");
    await expect(zipOf({ ...real, "word/vbaProject.bin": "x" }).then(detectType)).rejects.toThrow("macros");
    await expect(zipOf({ ...real, "[Content_Types].xml": "application/vnd.ms-word.document.macroEnabled.main+xml" }).then(detectType)).rejects.toThrow("macros");
    await expect(zipOf({ ...real, "word/document.xml": '<!DOCTYPE a [<!ENTITY b "c">]><a/>' }).then(detectType)).rejects.toThrow("damaged");
    expect(() => detectType(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]))).toThrow("older Word file");
    expect(() => detectType(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toThrow("could not be accepted");
  });
  it("refuses a zip bomb, declared or hidden", async () => {
    const big = "0".repeat(61 * 1024 * 1024);
    const bomb = await zipOf({ "[Content_Types].xml": "<Types/>", "word/document.xml": big });
    expect(bomb.length).toBeLessThan(200_000);
    expect(() => detectType(bomb)).toThrow("too large when unpacked");
    // The same file with the directory claiming the part is tiny.
    const lie = Buffer.from(bomb);
    for (let i = 0; i < lie.length - 4; i++) if (lie.readUInt32LE(i) === big.length) lie.writeUInt32LE(100, i);
    expect(() => detectType(lie)).toThrow("damaged");
    const many = Object.fromEntries(Array.from({ length: 2100 }, (_, i) => [`f${i}`, ""]));
    await expect(zipOf({ "[Content_Types].xml": "", "word/document.xml": "", ...many }).then(detectType)).rejects.toThrow("too many parts");
  });
  it("cleans names and writes a safe header", () => {
    expect(cleanFileName("../../etc/C:\\x\\My\u0000 CV\u202e.exe.pdf", "docx")).toBe("My CV .exe.docx");
    expect(cleanFileName("...", "pdf")).toBe("Document.pdf");
    expect(attachment('Zoë "x"\r\n.pdf')).toMatch(/^attachment; filename="Zoe x\.pdf"; filename\*=UTF-8''Zo%C3%AB%20%22x%22%0D%0A\.pdf$/);
  });
});

(process.env.STORAGE_BUCKET ? describeDb : describe.skip)("documents", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  let stranger: Awaited<ReturnType<typeof createTestUser>>;
  beforeAll(async () => {
    [owner, stranger] = await Promise.all([createTestUser(), createTestUser()]);
  });
  afterAll(async () => {
    for (const user of [owner, stranger]) {
      for (const d of await listDocuments(user.id)) await deleteDocument(user.id, d.id);
      await user.cleanup();
    }
  });

  it("uploads, downloads the same bytes, and deletes both the row and the file", async () => {
    const bytes = await docx("Ayu Lestari", "Pengalaman");
    const response = await uploadResponse(owner, upload(bytes, "CV Ayu.pdf"));
    expect(response.status).toBe(201);
    const { id, ...rest } = await response.json();
    expect(rest).toEqual({ fileName: "CV Ayu.docx", existing: false });
    expect(await getOwnedDocument(owner.id, id)).toMatchObject({ extractedText: "Ayu Lestari\n\nPengalaman".replace("\n\n", "\n"), extractionError: null });
    expect(JSON.stringify(await listDocuments(owner.id))).not.toContain("users/");

    const download = await downloadResponse(owner, id);
    expect(Object.fromEntries(download.headers)).toMatchObject({
      "content-disposition": "attachment; filename=\"CV Ayu.docx\"; filename*=UTF-8''CV%20Ayu.docx",
      "x-content-type-options": "nosniff",
      "cache-control": "private, no-store",
    });
    expect(Buffer.from(await download.arrayBuffer()).equals(Buffer.from(bytes))).toBe(true);

    const again = await uploadResponse(owner, upload(bytes, "another name.docx"));
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ id, fileName: "CV Ayu.docx", existing: true });

    for (const strangerId of [id, crypto.randomUUID(), "not-an-id"]) expect((await downloadResponse(stranger, strangerId)).status).toBe(404);
    const request = upload(bytes, "x");
    expect((await deleteResponse(stranger, id, request)).status).toBe(404);
    expect((await downloadResponse(owner, id)).status).toBe(200);

    expect((await deleteResponse(owner, id, request)).status).toBe(204);
    expect((await downloadResponse(owner, id)).status).toBe(404);
    await expect(storage.getObject(storage.documentKey(owner.id, id))).rejects.toThrow();
  });

  it("refuses wrong types, large bodies, other sites and broken requests", async () => {
    const status = async (r: Request) => (await uploadResponse(owner, r)).status;
    const text = new TextEncoder().encode("just text");
    expect(await status(upload(text, "cv.pdf"))).toBe(422);
    expect(await status(upload(new Uint8Array(), "cv.pdf"))).toBe(422);
    expect(await status(upload(new Uint8Array(4 * 1024 * 1024 + 20_000), "cv.pdf"))).toBe(413);
    expect(await status(upload(text, "cv.pdf", { origin: "https://evil.example" }))).toBe(403);
    expect(await status(new Request(`https://${HOST}/api/documents`, { method: "POST", body: "x", headers: { host: HOST } }))).toBe(403);
    expect(await status(new Request(`https://${HOST}/api/documents`, { method: "POST", body: "x", headers: { host: HOST, origin: `https://${HOST}` } }))).toBe(400);
    expect(await listDocuments(owner.id)).toEqual([]);
  });

  it("reads a PDF's text and pages, and keeps one it cannot read", async () => {
    const { bytes: pdf } = await renderCv({ fullName: "Ayu Lestari", contactLine: "", summary: { text: "", factIds: [] }, sections: [{ id: "s", title: "Experience", entries: [{ id: "e", heading: "Intern", organization: "PT A", dates: "Jun 2025 – Aug 2025", factIds: [], bullets: [] }] }] }, "pdf");
    const good = await storeDocument(owner.id, { fileName: "a.pdf", bytes: pdf });
    const row = await getOwnedDocument(owner.id, good.id);
    expect(row).toMatchObject({ pageCount: 1, extractionError: null });
    expect(row!.extractedText).toContain("Intern\tJun 2025 – Aug 2025");
    const bad = await storeDocument(owner.id, { fileName: "b.pdf", bytes: new TextEncoder().encode("%PDF-1.7 nothing here") });
    expect(await getOwnedDocument(owner.id, bad.id)).toMatchObject({ extractedText: null, extractionError: expect.stringContaining("could not be read") });
    expect((await readDocument(owner.id, bad.id))!.bytes.length).toBe(21);
  });

  it("removes the stored file when the row cannot be written", async () => {
    const put = vi.spyOn(storage, "putObject");
    const nobody = crypto.randomUUID();
    await expect(storeDocument(nobody, { fileName: "a.docx", bytes: await docx("orphan") })).rejects.toThrow();
    const [row] = await db().select().from(documents).where(eq(documents.userId, nobody));
    expect(row).toBeUndefined();
    const key = put.mock.calls[0]?.[0];
    put.mockRestore();
    expect(key).toContain(nobody);
    await expect(storage.getObject(key!)).rejects.toThrow();
  });

  it("stores a file once when it arrives twice at the same time", async () => {
    const bytes = await docx("twice");
    const both = await Promise.all([1, 2].map(() => storeDocument(owner.id, { fileName: "t.docx", bytes })));
    expect(both[0]!.id).toBe(both[1]!.id);
  });

  it("suggests facts once, unconfirmed and with their source", async () => {
    const lines = ["Experience", "Business Analyst Intern | PT Maju Jaya | Jun 2025 – Aug 2025", "* Supported a review of 40 stores", "Skills", "Excel, SQL"];
    const { id } = await storeDocument(owner.id, { fileName: "cv.docx", bytes: await docx(...lines) });
    await expect(suggestFacts(stranger, id)).rejects.toThrow("no longer exists");
    const runs = await Promise.all([suggestFacts(owner, id), suggestFacts(owner, id)]);
    expect(runs.reduce((n, r) => n + r.added, 0)).toBe(3);
    const other = await storeDocument(owner.id, { fileName: "cv2.docx", bytes: await docx("Ayu", ...lines) });
    expect(await suggestFacts(owner, other.id)).toEqual({ added: 0, known: 3 });

    const rows = await db().select().from(careerFacts).where(eq(careerFacts.userId, owner.id));
    expect(rows).toHaveLength(3);
    expect(rows.every((f) => f.status === "suggested" && f.sourceDocumentId === id)).toBe(true);
    const text = (await getOwnedDocument(owner.id, id))!.extractedText!;
    expect(rows.every((f) => f.sourceQuote && text.includes(f.sourceQuote))).toBe(true);
    expect(rows.find((f) => f.kind === "experience")).toMatchObject({ title: "Business Analyst Intern", organization: "PT Maju Jaya", detail: "Supported a review of 40 stores" });
  });

  it("saves an edited DOCX as a new document and leaves the original alone", async () => {
    const bytes = await docx("First line", "Second line");
    const { id } = await storeDocument(owner.id, { fileName: "Plan.docx", bytes });
    await expect(editDocument(stranger, id, [{ index: 1, text: "Hacked" }])).rejects.toThrow("no longer exists");
    const edited = await editDocument(owner, id, [{ index: 1, text: "Baris kedua" }]);
    expect(edited.id).not.toBe(id);
    expect(await getOwnedDocument(owner.id, edited.id)).toMatchObject({ fileName: "Plan (edited).docx", extractedText: "First line\nBaris kedua" });
    expect(Buffer.from((await readDocument(owner.id, id))!.bytes).equals(Buffer.from(bytes))).toBe(true);
    await expect(editDocument(owner, id, [{ index: 50, text: "x" }])).rejects.toThrow("not in this document");
    expect(await db().select().from(documents).where(and(eq(documents.userId, stranger.id)))).toEqual([]);
  });
});
