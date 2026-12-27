import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { parseSitemap, unpackSitemap } from "@/lib/discovery/sitemap";

const url = (loc: string, more = "") => `<url><loc>${loc}</loc>${more}</url>`;
const file = (inner: string) => `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${inner}</urlset>`;

describe("a sitemap", () => {
  it("gives addresses and days, once each", () => {
    const xml = file(url("https://a.example/job/1?x=1&amp;y=2", "<lastmod>2026-12-26T20:20:03-05:00</lastmod>") + url("<![CDATA[ https://a.example/job/2 ]]>") + url("https://a.example/job/2"));
    expect(parseSitemap(xml)).toEqual({
      kind: "pages",
      complete: true,
      entries: [
        { url: "https://a.example/job/1?x=1&y=2", lastmod: "2026-12-26" },
        { url: "https://a.example/job/2", lastmod: null },
      ],
    });
  });

  it("can be a list of sitemaps, an RSS file, use a prefix, or be empty", () => {
    expect(parseSitemap("<sitemapindex><sitemap><loc>https://a.example/1.xml</loc></sitemap></sitemapindex>")).toMatchObject({ kind: "index", complete: true, entries: [{ url: "https://a.example/1.xml" }] });
    expect(parseSitemap("<rss version=\"2.0\"><channel><link>https://a.example</link><item><title>Analyst</title><description><![CDATA[&lt;p&gt;a&lt;/p&gt;]]></description><link>https://a.example/job/1/</link></item></channel></rss>")).toMatchObject({
      kind: "pages",
      complete: true,
      entries: [{ url: "https://a.example/job/1/" }],
    });
    expect(parseSitemap("<s:urlset><s:url><s:loc>https://a.example/1</s:loc></s:url></s:urlset>")?.entries).toHaveLength(1);
    expect(parseSitemap('<urlset xmlns="x"/>')).toEqual({ kind: "pages", entries: [], complete: true });
  });

  it("does not take a picture for a page", () => {
    expect(parseSitemap(file(url("https://a.example/1", "<image:image><image:loc>https://a.example/p.png</image:loc></image:image>")))?.entries.map((e) => e.url)).toEqual(["https://a.example/1"]);
  });

  it("says when it is cut off or has an entry that cannot be read", () => {
    expect(parseSitemap(file(url("https://a.example/1") + url("https://a.example/2")).slice(0, -30))).toMatchObject({ complete: false, entries: [{ url: "https://a.example/1" }] });
    expect(parseSitemap(file(url("javascript:alert(1)")))).toMatchObject({ complete: false, entries: [] });
  });

  it("is not an error page", () => {
    expect(parseSitemap("<!DOCTYPE html><html><body>Not found</body></html>")).toBeNull();
    expect(parseSitemap("<html><body><urlset></urlset></body></html>")).toBeNull();
    expect(parseSitemap("")).toBeNull();
  });

  it("does not act on what a file declares", () => {
    const bomb = `<!DOCTYPE lolz [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;"><!ENTITY x SYSTEM "file:///etc/passwd">]>${file(url("https://a.example/&b;&x;"))}`;
    const [entry] = parseSitemap(bomb)!.entries;
    expect(entry!.url).not.toMatch(/aaaa|root:/);
  });

  it("stays quick with a hostile file", () => {
    const started = Date.now();
    parseSitemap(`<urlset>${"<url><loc".repeat(200_000)}`);
    parseSitemap(`<urlset>${"<url>".repeat(500_000)}`);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("can be packed, and a packed file cannot grow without limit", () => {
    expect(unpackSitemap(gzipSync(file("")))).toBe(file(""));
    expect(unpackSitemap(gzipSync(Buffer.alloc(60_000_000)))).toBeNull();
    expect(unpackSitemap(new Uint8Array([0x1f, 0x8b, 1, 2, 3]))).toBeNull();
  });
});
