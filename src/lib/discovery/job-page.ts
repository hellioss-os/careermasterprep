import { decodeEntities, readHtml } from "@/lib/jobs/html";
import { choosePosting, findPostings, isObject, list, readPosting, stated, type Json } from "@/lib/jobs/parse";
import type { FeedPlace } from "./types";

/** One vacancy as its own page states it. Null means the page did not say. */
export type JobPage = {
  title: string;
  company: string | null;
  places: FeedPlace[];
  employmentType: string | null;
  department: string | null;
  postedOn: string | null;
  /** The last day it is open. It can be in the past: some sites leave a page up. */
  deadline: string | null;
  description: string;
  url: string;
};

const LEAST_TEXT = 120;
const MAX_PLACES = 12;
/** What sites write when the page is still there and the vacancy is not. */
const EXPIRED =
  /\b(job|position|vacancy|posting|role|opportunity|requisition)\b.{0,40}\b(is no longer (available|active|open|accepting|posted)|has (been (filled|closed|removed)|expired|closed)|is (now )?(closed|filled|expired))\b|\bno longer accepting applications\b|\bapplications (are|have) (now )?closed\b/i;

/**
 * Reads the vacancy a page describes from the data it publishes for programs: JobPosting as JSON-LD, or as microdata.
 * Null when the page is not about one open vacancy: a list, a sign-in page, an expired one, or a page without that data.
 */
export function readJobPage(html: string, url: string): JobPage | null {
  const page = readHtml(html);
  const { postings, byId } = findPostings(page.jsonLd);
  const posting = choosePosting(postings.length ? postings : microdataPostings(html), page, url);
  if (!posting) return null;
  const draft = readPosting(posting, byId, "UTC");
  if (!draft.title || draft.description.length < LEAST_TEXT) return null;
  // The description itself can speak of roles that "are filled", so only the page around it counts.
  const at = page.text.indexOf(draft.description.slice(0, 60));
  if (EXPIRED.test(page.text.slice(0, at === -1 ? 600 : Math.min(at, 2000)))) return null;
  return {
    title: draft.title.slice(0, 300),
    company: draft.company,
    places: placesOf(posting),
    employmentType: draft.employmentType,
    department: stated(list(posting.occupationalCategory).filter((v) => typeof v === "string").join(", ")),
    postedOn: draft.postedOn,
    deadline: draft.deadline,
    description: draft.description,
    url,
  };
}

function placesOf(posting: Json): FeedPlace[] {
  const places = list(posting.jobLocation).flatMap((place): FeedPlace[] => {
    const address = isObject(place) ? (place.address ?? place.name) : place;
    if (!isObject(address)) {
      const text = stated(address);
      return text ? [{ text, country: null }] : [];
    }
    const country = stated(isObject(address.addressCountry) ? address.addressCountry.name : address.addressCountry);
    const parts = [stated(address.addressLocality), stated(address.addressRegion), country].filter((p) => p !== null);
    const text = [...new Set(parts.flatMap((p) => p.split(/,\s*/)))].join(", ") || stated(address.streetAddress);
    return text ? [{ text, country }] : [];
  });
  return [...new Map(places.map((p) => [`${p.text}|${p.country}`, p])).values()].slice(0, MAX_PLACES);
}

type Tag = { name: string; closing: boolean; attrs: string; start: number; end: number };
const MAX_TAG = 20_000;

/** Every tag, front to back. A ">" inside quotes does not end a tag, and scripts, styles and comments are skipped. */
function* tagsOf(html: string): Generator<Tag> {
  let pos = 0;
  for (;;) {
    const start = html.indexOf("<", pos);
    if (start === -1) return;
    if (html.startsWith("<!--", start)) {
      const end = html.indexOf("-->", start + 4);
      if (end === -1) return;
      pos = end + 3;
      continue;
    }
    const closing = html[start + 1] === "/";
    const nameAt = start + (closing ? 2 : 1);
    const name = /^[a-z][a-z\d-]{0,30}/i.exec(html.slice(nameAt, nameAt + 32))?.[0].toLowerCase();
    if (!name) {
      pos = start + 1;
      continue;
    }
    let i = nameAt + name.length;
    let quote = "";
    const limit = Math.min(html.length, i + MAX_TAG);
    for (; i < limit && (quote || html[i] !== ">"); i++) {
      const c = html[i]!;
      if (quote) quote = c === quote ? "" : quote;
      else if ((c === '"' || c === "'") && /[=\s]/.test(html[i - 1]!)) quote = c;
    }
    // A tag this long is broken markup. Going on after it keeps the time in step with the size of the page.
    if (i >= limit) {
      if (limit === html.length) return;
      pos = limit;
      continue;
    }
    yield { name, closing, attrs: html.slice(nameAt + name.length, i), start, end: i + 1 };
    pos = i + 1;
    if (!closing && (name === "script" || name === "style")) {
      const end = html.indexOf(`</${name}`, pos);
      if (end === -1) return;
      pos = end;
    }
  }
}

const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "));
const attribute = (attrs: string, name: string): string | null => {
  const m = new RegExp(`(?:^|\\s)${name}(?:\\s{0,5}=\\s{0,5}(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+)))?(?=[\\s/]|$)`, "i").exec(attrs);
  return m ? decodeEntities(m[1] ?? m[2] ?? m[3] ?? "") : null;
};
/** SuccessFactors writes "Fri Dec 04 02:01:00 UTC 2026". */
const plainDate = (value: string) => value.replace(/^\s*[a-z]{3} ([a-z]{3}) (\d{1,2}) [\d:]{5,8} [\w+:-]{1,9} (\d{4})\s*$/i, "$2 $1 $3");

/** JobPosting microdata in the shape of JSON-LD, so that one reader serves both. */
function microdataPostings(html: string): Json[] {
  if (!/itemtype\s{0,5}=\s{0,5}["']?https?:\/\/schema\.org\/JobPosting/i.test(html)) return [];
  const found: Json[] = [];
  type Open = { tag: string; depth: number; from: number; prop: string | null; value: string | null; item: Json | null };
  const open: Open[] = [];
  const scope = () => open.findLast((o) => o.item)?.item;
  const give = (prop: string, value: unknown) => {
    const into = scope();
    if (!into) return;
    for (const name of prop.split(/\s+/).filter(Boolean)) {
      const before = into[name];
      into[name] = before === undefined ? value : [...list(before).slice(0, 50), value];
    }
  };
  for (const tag of tagsOf(html)) {
    if (tag.closing) {
      const index = open.findLastIndex((o) => o.tag === tag.name);
      if (index === -1) continue;
      for (const o of open) if (o.tag === tag.name) o.depth--;
      // Whatever was left open inside ends here too.
      while (open.length > index && open[index]!.depth <= 0) {
        const o = open.pop()!;
        if (o.prop) give(o.prop, o.item ?? plainDate(o.value ?? html.slice(o.from, tag.start)));
      }
      continue;
    }
    const empty = VOID.has(tag.name);
    if (!empty) for (const o of open) if (o.tag === tag.name) o.depth++;
    if (!/item(prop|scope)/i.test(tag.attrs) || open.length > 100) continue;
    const prop = attribute(tag.attrs, "itemprop");
    const value = attribute(tag.attrs, "content") ?? (tag.name === "time" ? attribute(tag.attrs, "datetime") : /^(a|link)$/.test(tag.name) ? attribute(tag.attrs, "href") : null);
    if (empty) {
      if (prop && value) give(prop, plainDate(value));
      continue;
    }
    let item: Json | null = null;
    if (attribute(tag.attrs, "itemscope") !== null) {
      item = { "@type": (attribute(tag.attrs, "itemtype") ?? "").trim() };
      if (/schema\.org\/JobPosting$/i.test(item["@type"] as string) && found.length < 200) found.push(item);
    }
    open.push({ tag: tag.name, depth: 1, from: tag.end, prop, value, item });
  }
  return found;
}
