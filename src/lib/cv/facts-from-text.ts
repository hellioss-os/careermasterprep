import type { FactInput } from "@/lib/ai/types";
import { MONTH_PATTERN, PRESENT_PATTERN } from "./dates";
import { splitSkills } from "./skills";

/**
 * Suggests career facts from the text of a CV by fixed rules. It skips anything it cannot read with
 * confidence: the person can add a missing fact, but a wrong one costs them trust in the rest.
 */
export type SuggestedFact = Omit<FactInput, "id"> & {
  /** A passage copied exactly from the text. */
  sourceQuote: string;
};
type Kind = FactInput["kind"];

const HEADINGS: [Kind | null, string[]][] = [
  ["experience", ["experience", "work experience", "working experience", "professional experience", "professional experiences", "relevant experience", "internship experience", "internships", "internship", "employment", "employment history", "work history", "career history", "pengalaman", "pengalaman kerja", "pengalaman profesional", "pengalaman magang", "riwayat pekerjaan", "magang"]],
  ["education", ["education", "education background", "educational background", "academic background", "academic history", "pendidikan", "riwayat pendidikan", "latar belakang pendidikan", "pendidikan formal"]],
  ["leadership", ["leadership", "leadership experience", "leadership and activities", "leadership and organizational experience", "organizational experience", "organisational experience", "organizational experiences", "organisational experiences", "organization experience", "organizations", "activities", "extracurricular", "extracurricular activities", "extracurriculars", "volunteering", "volunteer experience", "volunteer work", "pengalaman organisasi", "organisasi", "riwayat organisasi", "kepemimpinan", "kepanitiaan", "kegiatan organisasi", "pengalaman sukarelawan"]],
  ["project", ["projects", "project", "academic projects", "selected projects", "project experience", "consulting projects", "proyek", "pengalaman proyek", "projek"]],
  ["skill", ["skills", "technical skills", "hard skills", "key skills", "core skills", "skills and tools", "tools", "software", "skills and interests", "skills and languages", "skills and certification", "skills and certifications", "certifications and skills", "skills certifications and languages", "keahlian dan sertifikasi", "additional skills", "keahlian", "keterampilan", "kemampuan", "kemampuan teknis", "keahlian teknis"]],
  ["award", ["awards", "honors", "honours", "honor and awards", "honour and awards", "honors and awards", "honours and awards", "awards and honors", "awards and achievements", "achievements", "scholarships", "competitions", "penghargaan", "prestasi", "beasiswa", "penghargaan dan prestasi"]],
  ["certification", ["certifications", "certification", "certificates", "licenses and certifications", "courses and certifications", "sertifikasi", "sertifikat", "sertifikasi dan pelatihan", "pelatihan dan sertifikasi"]],
  [null, ["summary", "professional summary", "career summary", "profile", "about", "about me", "objective", "career objective", "contact", "contact information", "personal information", "personal details", "references", "languages", "language", "interests", "hobbies", "publications", "additional information", "soft skills", "ringkasan", "profil", "tentang saya", "tentang", "tujuan karier", "kontak", "data pribadi", "informasi pribadi", "referensi", "bahasa", "minat", "hobi", "informasi tambahan"]],
];
const HEADING_KIND = new Map(HEADINGS.flatMap(([kind, names]) => names.map((n) => [n, kind] as const)));

export const headingOf = (line: string): Kind | null | undefined => {
  if (line.length > 60) return undefined;
  const key = line.toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
  return HEADING_KIND.get(key);
};

const POINT = `(?:(?:expected|anticipated|diharapkan|perkiraan|estimasi)\\s+)?(?:(?:\\d{1,2}\\s+)?(?:${MONTH_PATTERN})\\.?,?\\s+\\d{4}|(?:0?[1-9]|1[0-2])/\\d{4}|(?:19|20)\\d{2})`;
const OPEN = `(?:${PRESENT_PATTERN})`;
const TAIL = "(?:\\s*\\((?:expected|anticipated|in progress|diharapkan|sedang berjalan)\\))?";
const DASH = "\\s*(?:-|–|—|−|to|until|sampai(?: dengan)?|hingga|s\\/d|s\\.d\\.)\\s*";
const RANGE = new RegExp(`(?<![\\p{L}\\d])\\(?((?:${POINT})|(?:${MONTH_PATTERN})\\.?)${DASH}((?:${POINT}|${OPEN})${TAIL})(?![\\p{L}\\d/])\\)?`, "iu");
const SINGLE = new RegExp(`(?<![\\p{L}\\d/])\\(?(${POINT}${TAIL})(?![\\p{L}\\d/])\\)?`, "iu");

const ROLE = /(?<!\p{L})(?:intern(?:ship)?|part[- ]time|full[- ]time|contract|analyst|consultant|associate|assistant|manager|director|president|vice|head|lead|leader|coordinator|officer|staff|member|volunteer|secretary|treasurer|chair(?:man|person|woman)?|founder|co-founder|engineer|developer|designer|specialist|executive|representative|supervisor|administrator|tutor|teacher|lecturer|researcher|trainee|ambassador|mentor|captain|delegate|editor|writer|strategist|planner|advisor|adviser|accountant|auditor|cashier|freelancer?|magang|analis|konsultan|asisten|manajer|direktur|ketua|wakil|kepala|koordinator|anggota|sekretaris|bendahara|relawan|pendiri|pengajar|guru|peneliti|panitia|divisi|staf|karyawan)(?!\p{L})/iu;
const COMPANY = /(?<!\p{L})(?:PT|CV|Tbk|Ltd|LLC|LLP|Inc|Pte|Corp(?:oration)?|Company|Co|Group|Bank|Universitas|University|Institut|Institute|Foundation|Yayasan|Agency|Ministry|Kementerian|Club|Association|Society|Himpunan|Badan|BEM|Komunitas|Community|Council|School|Partners|Consulting|Advisory)(?!\p{L})/u;
const DEGREE = /(?<!\p{L})(?:bachelor(?:['’]?s)?|b\.?sc|b\.?a|bba|b\.?eng|b\.?com|master(?:['’]?s)?|m\.?sc|mba|m\.?a|ph\.?d|doctor(?:ate)?|diploma|degree|undergraduate|exchange (?:program(?:me)?|semester|student)|student exchange|sarjana|magister|s1|s2|s3|d3|d4|a[- ]levels?|high school diploma|international baccalaureate|ipa|ips|jurusan|program studi)(?!\p{L})/iu;
const SCHOOL = /(?<!\p{L})(?:universitas|university|institut(?:e)?|politeknik|polytechnic|college|school|sekolah|sma|smk|sman|academy|akademi|NUS|NTU|SMU|ITB|UGM)(?!\p{L})/iu;
// Some files print the mark twice.
const BULLET = /^\s*(?:(?:[•●▪◦‣■○∙·*]\s*)+|[-–—](?=\s)|o(?=\s)|\d{1,2}[.)](?=\s))\s*/u;

const MAX_LINE = 600;
type Line = { text: string; start: number; end: number; bullet: boolean; range: RegExpExecArray | null; blankBefore: boolean };

const strip = (s: string) => s.replace(/\s+/g, " ").replace(/^[\s,;|–—-]+|[\s,;|–—-]+$/gu, "").trim();
const segments = (s: string) => s.split(/\t+|\s{3,}|\s*\|\s*|\s+[–—-]\s+|\s+(?:@|at)\s+/u).map(strip).filter(Boolean);

type Names = { title: string; organization: string };
/** Decides which part is the role or degree and which is the employer or school. Null when that is not clear. */
function names(kind: Kind, parts: string[]): Names | null {
  const [isTitle, isOrg] = kind === "education" ? [DEGREE, SCHOOL] : [ROLE, COMPANY];
  const decide = (candidates: string[]): Names | null => {
    if (candidates.length < 2) return null;
    const titles = candidates.filter((c) => isTitle.test(c) && !(kind === "education" && SCHOOL.test(c)));
    const title = titles.length === 1 ? titles[0]! : titles.find((t) => !isOrg.test(t));
    if (!title || (titles.length > 1 && titles.filter((t) => !isOrg.test(t)).length !== 1)) return null;
    const others = candidates.filter((c) => c !== title);
    const organization = others.find((c) => isOrg.test(c)) ?? (kind === "education" ? undefined : others[0]);
    return organization && title.length <= 200 && organization.length <= 200 ? { title, organization } : null;
  };
  // "Business Analyst Intern, PT Maju Jaya": split on commas only when nothing else separates the two.
  return decide(parts) ?? (parts.length === 1 ? decide([parts[0]!.slice(0, parts[0]!.indexOf(",")), parts[0]!.slice(parts[0]!.indexOf(",") + 1)].map(strip).filter(Boolean)) : null);
}

/** Joins a line a PDF broke. "SKU-" and "level" were one word, "a" and "level" were two. */
const joined = (a: string, b: string) => (/[\p{L}\d][-–]$/u.test(a) && /^[\p{L}\d]/u.test(b) ? a + b : `${a} ${b}`);

function detailOf(body: Line[]): string {
  const detail: string[] = [];
  body.forEach((l, i) => {
    const words = l.text.replace(BULLET, "").trim();
    const previous = body[i - 1];
    // A PDF breaks long lines. Without a new bullet, a line that carries on belongs to the one before.
    const wrapped = !l.bullet && previous && !l.blankBefore && (body.some((b) => b.bullet) || /^[\p{Ll}\d(&]/u.test(words));
    if (wrapped && detail.length) detail[detail.length - 1] = joined(detail.at(-1)!, words);
    else if (words) detail.push(words);
  });
  return detail.join("\n").slice(0, 3000);
}

const withoutDate = (l: Line) => (l.range ? l.text.slice(0, l.range.index) + "\t" + l.text.slice(l.range.index + l.range[0].length) : l.text);

/** Where the other header lines sit around the line that has the dates. */
const LAYOUTS = [[0], [-1, 0], [-2, -1, 0], [0, 1], [-1, 0, 1], [0, 1, 2]];

function readEntries(kind: Kind, lines: Line[], text: string): SuggestedFact[] {
  const dated = lines.flatMap((l, i) => (l.range && !l.bullet && l.text.length <= 200 ? [i] : []));
  if (dated.length === 0) return [];
  const header = (at: number, layout: number[]): Names | null => {
    const used = layout.map((o) => lines[at + o]);
    if (used.some((l, i) => !l || l.bullet || l.text.length > 200 || (layout[i] !== 0 && l.range))) return null;
    const parts = used.flatMap((l) => segments(withoutDate(l!)));
    if (kind === "project") {
      const title = parts[0];
      return title && title.length <= 120 && !/[.]$/.test(title) ? { title, organization: "" } : null;
    }
    return names(kind, parts);
  };
  // Every line above the first date is part of that entry's header, so the first entry shows the layout for the section.
  const above = dated[0]!;
  if (above > 2) return [];
  const layout = LAYOUTS.find((l) => Math.min(...l) === -above && header(dated[0]!, l));
  if (!layout) return [];
  const first = Math.min(...layout);
  const last = Math.max(...layout);

  return dated.flatMap((at, n) => {
    const found = header(at, layout);
    if (!found) return [];
    const next = dated[n + 1];
    const from = at + last + 1;
    const to = next === undefined ? lines.length : next + first;
    const body = lines.slice(from, Math.max(from, to));
    const detail = detailOf(body);
    const range = lines[at]!.range!;
    const lastLine = body.at(-1) ?? lines[at + last]!;
    return [
      {
        kind,
        ...found,
        startDate: strip(range[1]!),
        endDate: strip(range[2]!),
        detail,
        sourceQuote: text.slice(lines[at + first]!.start, lastLine.end).slice(0, 2000),
      },
    ];
  });
}

const ENDS_SENTENCE = /[.;:,!?]$/;
const COMPANY_END = /(?<!\p{L})(?:Inc|Ltd|Co|Corp|Tbk|Pte)\.$/u;
/** A line that can name an employer or a role: short, and neither the end of a sentence nor the middle of one. */
const isName = (l: Line) => {
  const t = strip(withoutDate(l).replace(/\t/g, " "));
  return t.length > 1 && t.length <= 120 && !/^[\p{Ll}(&]/u.test(t) && (!ENDS_SENTENCE.test(t) || COMPANY_END.test(t));
};

/**
 * Reads the layout where the employer stands above the role, with bullets below and the date on a line of its own
 * or at the end of either one. One employer may have several roles. The bullets show where a header starts and ends.
 */
function readStacked(kind: Kind, lines: Line[], text: string): SuggestedFact[] {
  if (!lines.some((l) => l.bullet)) return [];
  const longest = Math.max(...lines.map((l) => l.text.length));
  const starts = lines.flatMap((l, i) => (l.bullet && !lines[i - 1]?.bullet ? [i] : []));
  type Header = { from: number; to: number; date: number; names: string[] };
  const headers: Header[] = [];
  for (const [n, to] of starts.entries()) {
    const after = n === 0 ? 0 : lines.findLastIndex((l, i) => i < to && l.bullet) + 1;
    const run = lines.slice(after, to);
    const dateAt = run.findLastIndex((l) => l.range);
    // Lines wrapped from the bullet above have no date near them.
    if (dateAt < 0) continue;
    const parts: { at: number; name: string }[] = [];
    let from = after + dateAt;
    for (let i = run.length - 1; i >= 0 && (parts.length < 2 || i === dateAt); i--) {
      const l = run[i]!;
      const name = strip(withoutDate(l).split("\t").find((s) => strip(s)) ?? "");
      if (!name) {
        if (i !== dateAt) break;
        continue;
      }
      if (!isName(l) || (l.range && i !== dateAt)) break;
      // The line above filled the page and did not end its sentence, so this one carries it on.
      const above = i > 0 ? run[i - 1]! : after > 0 ? lines[after - 1]! : null;
      if (i < dateAt && above && !above.range && above.text.length > longest * 0.8 && !ENDS_SENTENCE.test(above.text) && !COMPANY.test(name) && !ROLE.test(name) && !SCHOOL.test(name)) break;
      parts.unshift({ at: after + i, name });
      from = Math.min(from, after + i);
    }
    if (parts.length) headers.push({ from, to, date: after + dateAt, names: parts.map((p) => p.name) });
  }

  const [isTitle, isOrg] = kind === "education" ? [DEGREE, SCHOOL] : [ROLE, COMPANY];
  /** 1 when the employer stands first, -1 when the role does, 0 when the words do not say. */
  const order = (a: string, b: string) => {
    if (kind === "education" && isOrg.test(a) !== isOrg.test(b)) return isOrg.test(a) ? 1 : -1;
    if (isTitle.test(a) !== isTitle.test(b)) return isTitle.test(b) ? 1 : -1;
    return isOrg.test(a) !== isOrg.test(b) ? (isOrg.test(a) ? 1 : -1) : 0;
  };
  const votes = headers.reduce((n, h) => n + (h.names.length === 2 ? order(h.names[0]!, h.names[1]!) : 0), 0);

  let employer = "";
  const found: { header: Header; title: string; organization: string }[] = [];
  for (const h of headers) {
    const [a, b] = h.names as [string, string | undefined];
    if (b === undefined) {
      // A role alone belongs to the employer above it.
      const parts = segments(withoutDate(lines[h.date]!));
      const both = names(kind, parts);
      if (employer && isTitle.test(a) && !parts.some((p) => isOrg.test(p))) found.push({ header: h, title: a, organization: employer });
      else if (both) {
        employer = both.organization;
        found.push({ header: h, ...both });
      }
      continue;
    }
    const first = order(a, b) || Math.sign(votes);
    if (!first) continue;
    const [organization, title] = first > 0 ? [a, b] : [b, a];
    employer = organization;
    found.push({ header: h, title, organization });
  }

  return found.map(({ header, title, organization }) => {
    const next = headers[headers.indexOf(header) + 1];
    const body = lines.slice(header.to, next?.from ?? lines.length);
    const range = lines[header.date]!.range!;
    return {
      kind,
      title,
      organization,
      startDate: strip(range[1]!),
      endDate: strip(range[2]!),
      detail: detailOf(body),
      sourceQuote: text.slice(lines[header.from]!.start, body.at(-1)!.end).slice(0, 2000),
    };
  });
}

/** "Case A | Case B | Case C": names side by side, each with a year unless they are projects. */
function readRow(kind: Kind, lines: Line[], text: string): SuggestedFact[] {
  const rows: { words: string; from: number; to: number }[] = [];
  for (const l of lines) {
    const words = l.text.replace(BULLET, "");
    const open = rows.at(-1);
    if (open && !l.bullet && !l.blankBefore && open.words.includes(" | ") && (/[-–,&|]$/.test(open.words) || /^[\p{Ll}\d(&|]/u.test(words))) {
      open.words = joined(open.words, words);
      open.to = l.end;
    } else rows.push({ words, from: l.start, to: l.end });
  }
  return rows
    .filter((r) => r.words.includes(" | "))
    .flatMap((r) =>
      r.words.split(/\s+\|\s+/).flatMap((item) => {
        const range = RANGE.exec(item);
        const date = range ?? SINGLE.exec(item);
        const title = strip(date ? item.slice(0, date.index) + item.slice(date.index + date[0].length) : item);
        if (title.length < 3 || title.length > 160 || (!date && kind !== "project")) return [];
        return [{ kind, title, organization: "", startDate: range ? strip(range[1]!) : "", endDate: range ? strip(range[2]!) : date ? strip(date[1]!) : "", detail: "", sourceQuote: text.slice(r.from, r.to) }];
      }),
    );
}

const NOT_SKILLS = /^(?:interests?|hobbies|minat|hobi|soft skills?)\s*:/i;
const CERTIFICATES = /^(?:certifi\w+|licen[cs]es?|sertifi\w+)\s*:\s*/i;
const LABELLED = /^[\p{L}][\p{L}\s&/]{1,39}:/u;

/** Puts a list that runs over several lines back together, and splits "Certification: A | Languages: B". */
function labelledLines(lines: Line[], text: string): { words: string; quote: string }[] {
  const out: { words: string; from: number; to: number }[] = [];
  for (const l of lines) {
    const words = l.text.replace(BULLET, "");
    const open = out.at(-1);
    const carriesOn = open && !l.bullet && !l.blankBefore && !LABELLED.test(words) && LABELLED.test(open.words) && !/[.!?]$/.test(open.words) && (open.words.length > 70 || /[,&]$/.test(open.words));
    if (carriesOn) {
      open.words = joined(open.words, words);
      open.to = l.end;
    } else out.push({ words, from: l.start, to: l.end });
  }
  return out.flatMap(({ words, from, to }) =>
    words
      .split(/\s+\|\s+(?=[\p{L}][\p{L}\s&/]{1,39}:)/u)
      .map((part) => ({ words: part.trim(), quote: text.slice(from, to) })),
  );
}

function readSkills(lines: Line[], text: string): SuggestedFact[] {
  return labelledLines(lines, text).flatMap(({ words, quote }) => {
    if (NOT_SKILLS.test(words) || /[.!?]\s+\p{Lu}/u.test(words)) return [];
    if (CERTIFICATES.test(words)) return certificates(words.replace(CERTIFICATES, ""), quote);
    const items = splitSkills(words);
    const longest = LABELLED.test(words) ? 6 : 4;
    // Prose is not a list of skills.
    if (items.some((i) => i.replace(/\([^)]*\)/g, "").trim().split(/\s+/).length > longest || i.length > 80 || i.length < 2)) return [];
    return items.map((title) => ({ kind: "skill" as const, title, organization: "", startDate: "", endDate: "", detail: "", sourceQuote: quote }));
  });
}

/** "Data Analytics Certificate, Example Board (2024-2027)" with its years, one or several split by semicolons. */
const certificates = (words: string, quote: string): SuggestedFact[] =>
  words.split(/\s*;\s*/).flatMap((one) => {
    const range = RANGE.exec(one);
    const date = range ?? SINGLE.exec(one);
    const name = strip(date ? one.slice(0, date.index) : one);
    if (!name || name.length > 160) return [];
    const comma = name.lastIndexOf(",");
    const [title, organization] = comma > 0 ? [strip(name.slice(0, comma)), strip(name.slice(comma + 1))] : [name, ""];
    return [{ kind: "certification" as const, title, organization, startDate: range ? strip(range[1]!) : "", endDate: range ? strip(range[2]!) : date ? strip(date[1]!) : "", detail: "", sourceQuote: quote }];
  });

/** "[National] First Place (2025): Example Challenge by Example Society", which may run over two lines. */
const AWARD = /^(.{3,100}?)\s*\(((?:19|20)\d{2})\)\s*[:–—-]\s*(.+)$/u;
function readLabelledAwards(kind: Kind, lines: Line[], text: string): SuggestedFact[] {
  const items: { words: string; from: number; to: number }[] = [];
  for (const l of lines) {
    const words = l.text.replace(BULLET, "").trim();
    const open = items.at(-1);
    if (open && !l.bullet && !AWARD.test(words)) {
      open.words = joined(open.words, words);
      open.to = l.end;
    } else items.push({ words, from: l.start, to: l.end });
  }
  return items.flatMap(({ words, from, to }) => {
    const m = AWARD.exec(words);
    if (!m) return [];
    // What stands in brackets at the end tells more about the prize than its name does.
    const note = /^(.*?\p{L}.*?)\s*(\((?=[^)]*\d).{8,}\).*)$/u.exec(m[3]!);
    const [organization, detail] = note ? [strip(note[1]!), note[2]!.slice(0, note[2]!.lastIndexOf(")") + 1)] : [strip(m[3]!), ""];
    return organization.length <= 200 ? [{ kind, title: strip(m[1]!), organization, startDate: "", endDate: m[2]!, detail, sourceQuote: text.slice(from, to) }] : [];
  });
}

function readSingles(kind: Kind, lines: Line[]): SuggestedFact[] {
  return lines.flatMap((l) => {
    const line = l.text.replace(BULLET, "");
    const date = SINGLE.exec(line);
    // Without a date there is no telling a new award from the rest of the last one.
    if (!date || RANGE.test(line)) return [];
    const parts = segments(line.slice(0, date.index) + "\t" + line.slice(date.index + date[0].length));
    const title = parts[0];
    if (!title || title.length > 160 || parts.length > 2) return [];
    return [{ kind, title, organization: parts[1] ?? "", startDate: "", endDate: strip(date[1]!), detail: "", sourceQuote: l.text }];
  });
}

export const factKey = (f: Pick<FactInput, "kind" | "title" | "organization" | "startDate">) =>
  [f.kind, f.title, f.organization, f.startDate].map((s) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\d+#]+/gu, " ").trim()).join("|");

export function factsFromText(text: string): SuggestedFact[] {
  const sections: { kind: Kind | null; lines: Line[] }[] = [];
  let offset = 0;
  let blank = false;
  for (const raw of text.split("\n")) {
    const start = offset + (raw.length - raw.trimStart().length);
    offset += raw.length + 1;
    const trimmed = raw.trim();
    // No CV has a line this long. It is broken text, and slow to search.
    if (!trimmed || trimmed.length > MAX_LINE) {
      blank = true;
      continue;
    }
    const heading = BULLET.test(trimmed) ? undefined : headingOf(trimmed);
    if (heading !== undefined) sections.push({ kind: heading, lines: [] });
    else sections.at(-1)?.lines.push({ text: trimmed, start, end: start + trimmed.length, bullet: BULLET.test(trimmed), range: RANGE.exec(trimmed), blankBefore: blank });
    blank = false;
  }

  const seen = new Set<string>();
  return sections
    .flatMap(({ kind, lines }) => {
      if (!kind) return [];
      if (kind === "skill") return readSkills(lines, text);
      if (kind === "award" || kind === "certification") {
        const labelled = readLabelledAwards(kind, lines, text);
        const singles = readSingles(kind, lines);
        return labelled.length > 0 && labelled.length >= singles.length ? labelled : singles;
      }
      const stacked = readStacked(kind, lines, text);
      const plain = readEntries(kind, lines, text);
      const best = stacked.length >= plain.length ? stacked : plain;
      return best.length ? best : readRow(kind, lines, text);
    })
    .filter((f) => {
      const key = factKey(f);
      return !seen.has(key) && seen.add(key);
    })
    .slice(0, 80);
}

