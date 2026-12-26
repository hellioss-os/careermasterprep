import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Document, ExternalHyperlink, Packer, Paragraph, Table, TableCell, TableRow, TextRun } from "docx";
import JSZip from "jszip";
import { beforeAll, describe, expect, it } from "vitest";
import { editParagraphs, listParagraphs } from "@/lib/cv/docx-edit";
import { openZip, readEntry, replaceEntry } from "@/lib/cv/zip";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const TYPES = `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
const RELS = `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

async function make(body: string, streamFiles = false) {
  const zip = new JSZip();
  zip.file("[Content_Types].xml", TYPES);
  zip.file("_rels/.rels", RELS);
  zip.file("word/document.xml", `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="${W}" xmlns:r="x"><w:body>${body}</w:body></w:document>`);
  zip.file("word/other.bin", "untouched ".repeat(200));
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE", streamFiles });
}
const xmlOf = (docx: Uint8Array) => readEntry(openZip(docx), "word/document.xml").toString("utf8");
const bodyOf = (docx: Uint8Array) => /<w:body>(.*)<\/w:body>/s.exec(xmlOf(docx))![1]!;
const t = (s: string) => `<w:t xml:space="preserve">${s}</w:t>`;
const BOLD = "<w:rPr><w:b/></w:rPr>";

describe("editing one paragraph", () => {
  const first = `<w:p w:rsidR="00A1"><w:pPr><w:jc w:val="center"/></w:pPr><w:r>${BOLD}${t("Hello ")}</w:r><w:proofErr w:type="spellStart"/><w:r><w:rPr><w:i/></w:rPr>${t("world")}</w:r></w:p>`;
  const second = `<w:p><w:r>${t("R&amp;D &lt;2025&gt;")}<w:tab/>${t("Jakarta")}<w:br/>${t("caf\u00e9")}</w:r></w:p>`;

  it("keeps the first run's look and paragraph settings, and changes nothing else", async () => {
    const docx = await make(first + second);
    expect(listParagraphs(docx)).toMatchObject([
      { index: 0, text: "Hello world", mixedFormatting: true, locked: null },
      { index: 1, text: "R&D <2025>\tJakarta\ncafé", mixedFormatting: false },
    ]);
    const { bytes, changed } = editParagraphs(docx, [{ index: 0, text: "Hi & bye" }]);
    expect(changed).toBe(1);
    expect(bodyOf(bytes)).toBe(`<w:p w:rsidR="00A1"><w:pPr><w:jc w:val="center"/></w:pPr><w:r>${BOLD}${t("Hi &amp; bye")}</w:r></w:p>${second}`);
  });
  it("writes tabs, line breaks, special characters and spaces that read back the same", async () => {
    const text = '  5 < 6 & "7" > \u2018x\u2019\tŁódź\nNguyễn 😀 e\u2011mail  ';
    const { bytes } = editParagraphs(await make(first + second), [{ index: 1, text }]);
    expect(listParagraphs(bytes)[1]!.text).toBe(text);
    expect(bodyOf(bytes).startsWith(first)).toBe(true);
  });
  it("drops characters XML cannot hold and can empty a line", async () => {
    const docx = await make(first + second);
    expect(listParagraphs(editParagraphs(docx, [{ index: 0, text: "a\u0000b\u0007" }]).bytes)[0]!.text).toBe("ab");
    expect(listParagraphs(editParagraphs(docx, [{ index: 0, text: "" }]).bytes).map((p) => p.index)).toEqual([1]);
  });
  it("keeps bookmarks", async () => {
    const docx = await make(`<w:p><w:bookmarkStart w:id="0" w:name="a"/><w:r>${t("one")}</w:r><w:bookmarkEnd w:id="0"/></w:p>`);
    const out = bodyOf(editParagraphs(docx, [{ index: 0, text: "two" }]).bytes);
    expect(out).toContain("bookmarkStart");
    expect(out).toContain("bookmarkEnd");
  });
  it("does not lose its place on quotes, comments or odd attributes", async () => {
    const docx = await make(`<!-- <w:p> --><w:p w:x="a > b"><w:r>${t("one")}</w:r></w:p><w:p/>${second}`);
    expect(listParagraphs(docx).map((p) => p.index)).toEqual([0, 2]);
    expect(bodyOf(editParagraphs(docx, [{ index: 0, text: "two" }]).bytes)).toBe(`<!-- <w:p> --><w:p w:x="a > b"><w:r>${t("two")}</w:r></w:p><w:p/>${second}`);
  });
  it("trims text that Word would trim", async () => {
    expect(listParagraphs(await make(`<w:p><w:r><w:t> one </w:t></w:r></w:p>`))[0]!.text).toBe("one");
  });
});

describe("links", () => {
  const link = `<w:hyperlink r:id="rId5"><w:r><w:rPr><w:u/></w:rPr>${t("site")}</w:r></w:hyperlink>`;
  const body = `<w:p><w:r>${BOLD}${t("My site: ")}</w:r>${link}<w:r>${t(" today")}</w:r></w:p>`;
  it("stay with their target while the words around them change", async () => {
    const docx = await make(body);
    expect(listParagraphs(docx)[0]).toMatchObject({ text: "My site: site today", links: ["site"], locked: null });
    expect(bodyOf(editParagraphs(docx, [{ index: 0, text: "My site: site now" }]).bytes)).toBe(`<w:p><w:r>${BOLD}${t("My site: ")}</w:r>${link}<w:r>${t(" now")}</w:r></w:p>`);
    expect(bodyOf(editParagraphs(docx, [{ index: 0, text: "Our own site: site today" }]).bytes)).toBe(`<w:p><w:r>${BOLD}${t("Our own site: ")}</w:r>${link}<w:r>${t(" today")}</w:r></w:p>`);
    expect(bodyOf(editParagraphs(docx, [{ index: 0, text: "site today" }]).bytes)).toBe(`<w:p>${link}<w:r>${t(" today")}</w:r></w:p>`);
  });
  it("cannot be reworded", async () => {
    const docx = await make(body);
    expect(() => editParagraphs(docx, [{ index: 0, text: "Nothing here" }])).toThrow("must stay as they are");
  });
});

describe("paragraphs that are refused", () => {
  const field = (type: string) => `<w:r><w:fldChar w:fldCharType="${type}"/></w:r>`;
  const plain = `<w:p><w:r>${t("inside")}</w:r></w:p>`;
  it.each([
    ["a field", `<w:p>${field("begin")}<w:r><w:instrText>PAGE</w:instrText></w:r>${field("end")}<w:r>${t("x")}</w:r></w:p>`, "field"],
    ["a simple field", `<w:p><w:fldSimple w:instr="DATE"><w:r>${t("x")}</w:r></w:fldSimple><w:r>${t("x")}</w:r></w:p>`, "field"],
    ["an insertion", `<w:p><w:r>${t("x")}</w:r><w:ins w:id="1"><w:r>${t("y")}</w:r></w:ins></w:p>`, "tracked"],
    ["a deletion", `<w:p><w:r>${t("x")}</w:r><w:del w:id="1"><w:r><w:delText>y</w:delText></w:r></w:del></w:p>`, "tracked"],
    ["a tracked format change", `<w:p><w:r><w:rPr><w:rPrChange w:id="1"/></w:rPr>${t("x")}</w:r></w:p>`, "tracked"],
    ["a picture", `<w:p><w:r>${t("x")}<w:drawing/></w:r></w:p>`, "picture"],
    ["a footnote", `<w:p><w:r>${t("x")}<w:footnoteReference w:id="2"/></w:r></w:p>`, "footnote"],
    ["a page break", `<w:p><w:r>${t("x")}<w:br w:type="page"/></w:r></w:p>`, "does not know"],
    ["a symbol", `<w:p><w:r>${t("x")}<w:sym w:char="F0B7"/></w:r></w:p>`, "does not know"],
    ["a bound form field", `<w:sdt><w:sdtPr><w:dataBinding/></w:sdtPr><w:sdtContent>${plain}</w:sdtContent></w:sdt>`, "form field"],
  ])("%s", async (_, body, reason) => {
    const docx = await make(body);
    expect(listParagraphs(docx)[0]!.locked).toContain(reason);
    expect(() => editParagraphs(docx, [{ index: 0, text: "new" }])).toThrow("cannot be edited here");
  });
  it("text in the middle of a field that spans paragraphs", async () => {
    const docx = await make(`<w:p>${field("begin")}<w:r>${t("a")}</w:r></w:p>${plain}<w:p>${field("end")}<w:r>${t("b")}</w:r></w:p>${plain}`);
    expect(listParagraphs(docx).map((p) => p.locked === null)).toEqual([false, false, false, true]);
  });
  it("text boxes, without upsetting the positions after them", async () => {
    const docx = await make(`<w:p><w:r>${t("x")}<w:pict><w:txbxContent>${plain}</w:txbxContent></w:pict></w:r></w:p><w:p><w:r>${t("after")}</w:r></w:p>`);
    expect(listParagraphs(docx).map((p) => [p.index, p.locked === null])).toEqual([[0, false], [1, false], [2, true]]);
    expect(listParagraphs(editParagraphs(docx, [{ index: 2, text: "changed" }]).bytes).at(-1)!.text).toBe("changed");
  });
  it("nonsense requests", async () => {
    const docx = await make(plain);
    expect(() => editParagraphs(docx, [{ index: 9, text: "x" }])).toThrow("not in this document");
    expect(() => editParagraphs(docx, [{ index: 0, text: "inside" }])).toThrow("No text was changed");
    expect(() => editParagraphs(docx, [{ index: 0, text: "a" }, { index: 0, text: "b" }])).toThrow("twice");
    await expect(make("<w:p><w:r></w:p>").then(listParagraphs)).rejects.toThrow("could not be read safely");
  });
});

describe("the rest of the file", () => {
  it.each([false, true])("is byte for byte the same (sizes after the data: %s)", async (streamFiles) => {
    const docx = await make(`<w:p><w:r>${t("one")}</w:r></w:p>`, streamFiles);
    const before = openZip(docx);
    const { bytes } = editParagraphs(docx, [{ index: 0, text: "a much longer line than before, so that offsets move ".repeat(20) }]);
    const after = openZip(bytes);
    expect(after.entries.map((e) => e.name)).toEqual(before.entries.map((e) => e.name));
    for (const [i, e] of before.entries.entries()) {
      if (e.name === "word/document.xml") continue;
      const same = after.entries[i]!;
      const packed = (z: typeof before, x: typeof e) => z.buffer.subarray(x.local, x.local + 30 + x.name.length + x.compressedSize);
      expect(packed(after, same).equals(packed(before, e))).toBe(true);
      expect(readEntry(after, e.name).equals(readEntry(before, e.name))).toBe(true);
    }
    const reread = await JSZip.loadAsync(bytes, { checkCRC32: true });
    expect(await reread.file("word/other.bin")!.async("string")).toBe("untouched ".repeat(200));
  });
  it("replaces an entry with itself without changing what it says", async () => {
    const zip = openZip(await make("<w:p/>"));
    const same = openZip(replaceEntry(zip, "word/document.xml", readEntry(zip, "word/document.xml")));
    expect(readEntry(same, "word/document.xml").equals(readEntry(zip, "word/document.xml"))).toBe(true);
  });
});

describe("a file with tables, links and styles, in LibreOffice", () => {
  let docx: Uint8Array;
  beforeAll(async () => {
    docx = await Packer.toBuffer(
      new Document({
        sections: [
          {
            children: [
              new Paragraph({ children: [new TextRun({ text: "Ayu Lestari", bold: true, size: 32 })] }),
              new Paragraph({ children: [new TextRun("See "), new ExternalHyperlink({ link: "https://example.com", children: [new TextRun({ text: "my page", style: "Hyperlink" })] }), new TextRun(" for more")] }),
              new Table({ rows: [new TableRow({ children: [new TableCell({ children: [new Paragraph("Cell one")] }), new TableCell({ children: [new Paragraph("Cell two")] })] })] }),
              new Paragraph("Last line"),
            ],
          },
        ],
      }),
    );
  });
  it("edits a cell and a line with a link", () => {
    const list = listParagraphs(docx);
    expect(list.map((p) => [p.text, p.inTable, p.locked])).toEqual([
      ["Ayu Lestari", false, null],
      ["See my page for more", false, null],
      ["Cell one", true, null],
      ["Cell two", true, null],
      ["Last line", false, null],
    ]);
  });
  it.skipIf(!existsSync("/usr/bin/soffice"))("reopens with the changes and the rest intact", { timeout: 120_000 }, () => {
    const at = (text: string) => listParagraphs(docx).find((p) => p.text === text)!.index;
    const { bytes } = editParagraphs(docx, [
      { index: at("Cell two"), text: "Sel kedua: Rp 500 juta & <25%>" },
      { index: at("See my page for more"), text: "Visit my page today" },
    ]);
    const dir = mkdtempSync(path.join(tmpdir(), "cv-docx-"));
    try {
      writeFileSync(path.join(dir, "a.docx"), bytes);
      execFileSync("soffice", [`-env:UserInstallation=file://${dir}/profile`, "--headless", "--convert-to", "txt:Text (encoded):UTF8", "--outdir", dir, path.join(dir, "a.docx")], { stdio: "ignore" });
      const text = readFileSync(path.join(dir, "a.txt"), "utf8");
      for (const s of ["Ayu Lestari", "Visit my page today", "Cell one", "Sel kedua: Rp 500 juta & <25%>", "Last line"]) expect(text).toContain(s);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
