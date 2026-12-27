import { oneLine } from "@/lib/jobs/text";
import { countriesFromText } from "../countries";
import type { BoardReader } from "./types";
import { isCut, restore, slugWords, withoutSite, writtenAs } from "./written";

/** "uk.linkedin.com" lists what is in the United Kingdom. */
const countryOfHost = (host: string) => {
  const code = /^([a-z]{2})\.linkedin\.com$/.exec(host)?.[1]?.toUpperCase();
  return code === "UK" ? "GB" : (code ?? null);
};
/** Capitalised names and commas. "in Singapore where you will …" is a sentence and not a place. */
const PLACE = /^\s+in\s+(\p{Lu}[\p{L}'’-]*(?:,?\s(?:\p{Lu}[\p{L}'’-]*|of|and|upon|de|den|la|am))*)(?:\.(?:\s|$)|\s*\||$)/u;

/** /jobs/view/<title>-at-<employer>-<number>, and /jobs/view/<number> */
export const readLinkedIn: BoardReader = (url, rawTitle, excerpt) => {
  const found = /^\/jobs\/view\/(?:([^/]+)-)?(\d{6,})\/?$/.exec(url.pathname);
  if (!found) return null;
  const [, slug = "", id = ""] = found;
  const title = withoutSite(rawTitle);
  const host = countryOfHost(url.hostname);
  const draft = { externalId: id, title: null as string | null, company: null as string | null, location: null as string | null };
  const words = slugWords(slug);
  const splits = words.flatMap((w, i) => (w === "at" && i > 0 && i < words.length - 1 ? [i] : []));
  // "Analyst at Large at Acme": with two of them only a title that stands alone tells where the employer begins.
  const split = splits.length > 1 && !isCut(title) ? splits.find((i) => writtenAs(words.slice(0, i), title)?.text.length === title.length) : splits.length === 1 ? splits[0] : undefined;
  const hiring = /^(.+?) hiring (.+?)(?: in ([^|]+?))?$/.exec(title);

  if (split !== undefined) {
    draft.title = restore(words.slice(0, split), [title, excerpt]).text;
    const name = words.slice(split + 1);
    const employer = restore(name, [title, excerpt]);
    // "s-p-global" could be written in several ways.
    draft.company = employer.seen || !name.some((w) => w.length === 1) ? employer.text : null;
    for (const text of [excerpt, title]) {
      const at = writtenAs(name, text);
      draft.location ??= (at && PLACE.exec(text.slice(at.end))?.[1]) ?? null;
    }
  } else if (hiring && !isCut(title)) {
    draft.company = hiring[1]!;
    draft.title = hiring[2]!;
    draft.location = hiring[3] ?? null;
  }
  // "Full-time Entry level role." is the board's own line.
  const [, kind = null, level = null] = /\b(Full-time|Part-time|Contract|Temporary|Internship|Other) (Entry level|Associate|Mid-Senior level|Director|Executive|Internship|Not Applicable) role\b/.exec(excerpt) ?? [];
  const named = draft.location ? countriesFromText(draft.location) : [];
  return {
    ...draft,
    location: draft.location && oneLine(draft.location),
    url: `https://${url.hostname}${url.pathname.replace(/\/$/, "")}`,
    countries: named.length ? named : host ? [host] : countriesFromText(draft.title ?? ""),
    employmentType: kind === "Other" ? null : kind,
    level,
    closed: /\bno longer accepting applications\b/i.test(excerpt),
  };
};
