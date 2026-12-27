import { oneLine } from "@/lib/jobs/text";
import { countriesFromText } from "../countries";
import type { BoardReader } from "./types";
import { isCut, restore, slugWords, withoutSite, writtenAs } from "./written";

const COUNTRY: Record<string, string> = { id: "ID", sg: "SG", my: "MY", vn: "VN", tw: "TW" };
const TYPES: [RegExp, string][] = [
  [/\b(internship|magang)\b/i, "Internship"],
  [/\b(full[- ]time|penuh waktu)\b/i, "Full-time"],
  [/\b(kontrak|contract)\b/i, "Contract"],
  [/\b(part[- ]time|paruh waktu)\b/i, "Part-time"],
];
const TERMS = String.raw`(?:Pengalaman|Full[- ]time|Internship|Kontrak|Contract|Part[- ]time|Paruh|Penuh|Magang|Freelance|Harian|Project|Penempatan|Minimal)`;

/** "Pt Contoh" and "pt contoh" are the same prefix, written "PT" everywhere else. */
const tidyName = (name: string) => oneLine(name).replace(/^pt\.? /i, "PT ").replace(/[\s,;-]+$/, "").replace(/(?<!\b(?:ltd|inc|co|corp|tbk))\.$/i, "") || null;

/** /opportunities/jobs/<title>/<id>, with the country of the site in front. */
export const readGlints: BoardReader = (url, rawTitle, excerpt) => {
  const found = /^\/(?:([a-z]{2})\/)?(?:[a-z]{2}\/)?opportunities\/jobs\/([^/]+)\/([\da-f]{8}-[\da-f-]{27})\/?$/i.exec(url.pathname);
  if (!found) return null;
  const [, site = "", slug = "", id = ""] = found;
  const closed = /\((closed|ditutup)\)/i.test(rawTitle);
  const title = withoutSite(rawTitle.replace(/,?\s*\((closed|ditutup)\)/gi, ""));
  const words = slugWords(slug);
  const texts = [title, excerpt];

  let company: string | null = null;
  let location: string | null = null;
  // "Lowongan kerja Business Analyst di Contoh. Full time, penempatan di Jakarta Selatan."
  const said = writtenAs(words, excerpt);
  const sentence = said && new RegExp(String.raw`^\s*(?:di|at)\s+(.+?)\.\s+${TERMS}`, "i").exec(excerpt.slice(said.end))?.[1];
  // "Deskripsi pekerjaan Management Trainee PT Contoh · …" and "Management Trainee. PT Contoh. Rp 6.000.000"
  const listed = said && (/\bpekerjaan\s+$/i.test(excerpt.slice(0, said.end - said.text.length)) ? /^\s+([^·]{2,80}?)\s*·/ : /^\)?\.\s+([^·]{2,80}?)\.\s+Rp\s?\d/).exec(excerpt.slice(said.end))?.[1];
  if (sentence ?? listed) company = (sentence ?? listed)!;
  const inTitle = writtenAs(words, title);
  const rest = inTitle ? title.slice(inTitle.end) : "";
  // The title goes on with the employer, and with the city after a comma.
  const after = /^\)?\s*(?:(?:jobs )?(?:di|at)|[-–])\s+(.+)$/i.exec(rest)?.[1];
  if (!company && after) {
    const cut = isCut(after);
    const [name = "", ...place] = after.replace(/\s*(\.\.\.|…)\s*$/, "").split(/,\s*/).filter((part, i) => i === 0 || part);
    if (!cut || place.length || /,\s*(\.\.\.|…)\s*$/.test(after)) company = name;
    else {
      // Cut off inside the name. The excerpt often has all of it: "… (S1). PT Contoh Solusi · Jakarta Utara, DKI Jakarta."
      const start = writtenAs(slugWords(name), excerpt);
      company = (start && /^((?:PT\.\s*)?[^·.|]*?)\s*(?:·|\.(?:\s|$))/i.exec(excerpt.slice(start.end - start.text.length))?.[1]) ?? null;
    }
    if (!cut && place.length) location = place.join(", ");
  }
  location = /\bpenempatan di ([^.…]+?)(?:\.|$)/i.exec(excerpt)?.[1] ?? (company && new RegExp(String.raw`·\s*([^·.…]{3,60}?)\.?$`).exec(excerpt)?.[1]) ?? location;
  const named = location ? countriesFromText(location) : [];
  return {
    externalId: id.toLowerCase(),
    url: `https://glints.com${url.pathname.replace(/\/$/, "")}`,
    title: restore(words, texts).text,
    company: company && tidyName(company),
    location: location && oneLine(location),
    countries: named.length ? named : COUNTRY[site] ? [COUNTRY[site]] : [],
    employmentType: TYPES.find(([pattern]) => pattern.test(excerpt))?.[1] ?? null,
    level: null,
    closed,
  };
};
