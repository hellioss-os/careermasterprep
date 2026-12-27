import { oneLine } from "@/lib/jobs/text";
import { countriesFromText } from "../countries";
import type { BoardReader } from "./types";
import { isCut, restore, slugWords, withoutSite, writtenAs } from "./written";

/** "uk.linkedin.com" lists what is in the United Kingdom. */
const countryOfHost = (host: string) => {
  const code = /^([a-z]{2})\.linkedin\.com$/.exec(host)?.[1]?.toUpperCase();
  return code === "UK" ? "GB" : (code ?? null);
};
/** After the employer: " in London, England.", ", Jakarta." or " — Jakarta". "in Singapore where you will …" is a sentence and not a place. */
const PLACE = /^(?:\s+in\s+|,\s+|\s+—\s+)(\p{Lu}[\p{L}'’-]*(?:,?\s(?:\p{Lu}[\p{L}'’-]*|of|and|upon|de|den|la|am))*)(?:\.(?:\s|$)|\s*\||$)/u;
/** The board's own line below a vacancy, in the languages of the countries the app covers most. */
const LINE = /\b(Full-time|Part-time|Contract|Temporary|Internship|Other|Penuh waktu|Paruh waktu|Kontrak|Sementara|Magang|Lainnya|Fulltime|Parttime) (Entry level|Associate|Mid-Senior level|Director|Executive|Internship|Not Applicable|Tingkat pemula|Asosiasi|Senior tingkat menengah|Direktur|Eksekutif|Magang|Instapniveau|Medewerker|Senior medewerker|Stagiair)\b/;
const TYPES: Record<string, string> = { "Penuh waktu": "Full-time", "Paruh waktu": "Part-time", Kontrak: "Contract", Sementara: "Temporary", Magang: "Internship", Fulltime: "Full-time", Parttime: "Part-time" };
const LEVELS: Record<string, string> = { "Tingkat pemula": "Entry level", Asosiasi: "Associate", "Senior tingkat menengah": "Mid-Senior level", Direktur: "Director", Eksekutif: "Executive", Magang: "Internship", Instapniveau: "Entry level", Medewerker: "Associate", "Senior medewerker": "Mid-Senior level", Stagiair: "Internship" };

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
    // A number at the end is the reference of whoever posted it.
    const role = words.slice(0, split);
    while (role.length > 2 && /^\d{4,}$/.test(role.at(-1)!) && !/^20\d\d$/.test(role.at(-1)!)) role.pop();
    draft.title = restore(role, [title, excerpt]).text;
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
  // "Consulting Associate @ Contoso at Fabrikam": the one who posts it is not the employer.
  if (/ @ /.test(draft.title ?? "")) draft.company = null;
  const [, kind = null, level = null] = LINE.exec(excerpt) ?? [];
  const named = draft.location ? countriesFromText(draft.location) : [];
  return {
    ...draft,
    location: draft.location && oneLine(draft.location),
    url: `https://${url.hostname}${url.pathname.replace(/\/$/, "")}`,
    countries: named.length ? named : host ? [host] : countriesFromText(draft.title ?? ""),
    employmentType: kind && (/^(Other|Lainnya)$/.test(kind) ? null : (TYPES[kind] ?? kind)),
    level: level && (LEVELS[level] ?? level),
    closed: /\bno longer accepting applications\b|\btidak lagi menerima lamaran\b/i.test(excerpt),
  };
};
