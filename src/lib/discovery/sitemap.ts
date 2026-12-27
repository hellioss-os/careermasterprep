import { gunzipSync } from "node:zlib";
import { decodeEntities } from "@/lib/jobs/html";

/** `lastmod` is YYYY-MM-DD, or null when the sitemap gives none that can be read. */
export type SitemapEntry = { url: string; lastmod: string | null };
export type Sitemap = {
  /** "index": the entries are more sitemaps. */
  kind: "index" | "pages";
  entries: SitemapEntry[];
  /** False when it was cut off, too long, or had entries that could not be read. Nothing may be concluded from what is missing then. */
  complete: boolean;
};

/** The limits of the sitemap protocol. */
const MAX_ENTRIES = 50_000;
const MAX_BYTES = 50_000_000;

/** The text of a sitemap file, unpacked when it is gzip. Null when it is damaged or unpacks to more than the limit. */
export function unpackSitemap(bytes: Uint8Array): string | null {
  try {
    const plain = bytes[0] === 0x1f && bytes[1] === 0x8b ? gunzipSync(bytes, { maxOutputLength: MAX_BYTES }) : bytes;
    return plain.length > MAX_BYTES ? null : new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

/**
 * Reads a sitemap, or an RSS file in its place, by looking for its three tags, from start to end. Declarations are never acted on, so an entity a file
 * defines for itself stays plain text and no file can grow in memory. Null when it is not a sitemap, for example an error page.
 */
export function parseSitemap(xml: string): Sitemap | null {
  const root = /<([\w-]{1,20}:)?(urlset|sitemapindex|rss)(?=[\s>/])/i.exec(xml);
  if (!root || /<html[\s>]/i.test(xml.slice(0, root.index))) return null;
  const kind = root[2]!.toLowerCase() === "sitemapindex" ? "index" : "pages";
  // SuccessFactors gives some of its sites an RSS file at the address of the sitemap, with a <link> in each <item>.
  const [item, address] = kind === "index" ? ["sitemap", "loc"] : root[2]!.toLowerCase() === "rss" ? ["item", "link"] : ["url", "loc"];
  // Prefixed tags such as <image:loc> are pictures, not pages, unless the whole file uses that prefix.
  const prefix = root[1] ?? "";
  const entries: SitemapEntry[] = [];
  const seen = new Set<string>();
  let complete = new RegExp(`</${prefix}${root[2]}\\s{0,20}>`, "i").test(xml.slice(-2000)) || /^[^<>]{0,1500}\/>/.test(xml.slice(root.index + 1, root.index + 1600));
  let current: { url: string | null; lastmod: string | null } | null = null;
  const tags = new RegExp(`<(/?)${prefix}(${item}|${address}|lastmod)(?=[\\s>/])[^<>]{0,500}>`, "gi");
  tags.lastIndex = root.index + root[0].length;
  for (let tag = tags.exec(xml); tag; tag = tags.exec(xml)) {
    const closing = tag[1] === "/";
    const name = tag[2]!.toLowerCase();
    if (name === item) {
      if (!closing) current = { url: null, lastmod: null };
      else if (current) {
        if (!current.url) complete = false;
        else if (!seen.has(current.url)) {
          if (entries.length >= MAX_ENTRIES) return { kind, entries, complete: false };
          seen.add(current.url);
          entries.push({ url: current.url, lastmod: current.lastmod });
        }
        current = null;
      }
      continue;
    }
    if (closing || !current) continue;
    const from = tags.lastIndex;
    const end = xml.indexOf("</", from);
    if (end === -1) break;
    const value = decodeEntities(xml.slice(from, Math.min(end, from + 4000)).replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "")).trim();
    if (name === address) current.url ??= webAddress(value);
    else current.lastmod ??= /^\d{4}-\d{2}-\d{2}/.exec(value)?.[0] ?? null;
    tags.lastIndex = end;
  }
  if (current) complete = false;
  return { kind, entries, complete };
}

function webAddress(value: string): string | null {
  if (value.length > 2000) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
