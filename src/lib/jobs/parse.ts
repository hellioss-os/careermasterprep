import { htmlToText, readHtml, type PageContent } from "./html";
import { closingDay, parseStatedDate } from "./stated-date";
import { oneLine, tidyParagraphs } from "./text";

export const MAX_DESCRIPTION = 60_000;

/** Null always means the posting did not say. */
export type JobDraft = {
  title: string | null;
  company: string | null;
  location: string | null;
  employmentType: string | null;
  salary: string | null;
  postedOn: string | null;
  deadline: string | null;
  description: string;
};
type Details = Omit<JobDraft, "description">;
const NOTHING: Details = { title: null, company: null, location: null, employmentType: null, salary: null, postedOn: null, deadline: null };

/** A stated value, or null for blanks and stand-ins such as "N/A". */
export function stated(value: unknown, max = 200): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = oneLine(htmlToText(String(value)));
  if (!text || text.length > max || /^(n\/?a|-+|none|null|undefined|tba|tbd|unknown|not (stated|specified|disclosed|available)|unspecified|tidak disebutkan)$/i.test(text)) return null;
  return text;
}

export type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);
const isPosting = (o: Json) => list(o["@type"]).some((t) => typeof t === "string" && /(^|[/:#])JobPosting$/i.test(t.trim()));

function parseLoose(raw: string): unknown {
  const text = raw.replace(/^\s*(?:<!--|\/\*<!\[CDATA\[\*\/|<!\[CDATA\[)/, "").replace(/(?:-->|\/\*\]\]>\*\/|\]\]>)\s*$/, "").trim();
  // Raw line breaks inside strings are the usual mistake on real career sites.
  for (const attempt of [text, text.replace(/[\u0000-\u001f]/g, " ").replace(/;\s*$/, "")]) {
    try {
      return JSON.parse(attempt);
    } catch {
      // Try the next form, or give up and use the visible page.
    }
  }
  return null;
}

/** All JobPosting objects in the page's JSON-LD, and every object that has an @id. */
export function findPostings(scripts: string[]) {
  const postings: Json[] = [];
  const byId = new Map<string, Json>();
  const queue: unknown[] = scripts.map(parseLoose);
  for (let i = 0; i < queue.length && i < 5000; i++) {
    const node = queue[i];
    if (Array.isArray(node)) for (const item of node) queue.push(item);
    else if (isObject(node)) {
      if (typeof node["@id"] === "string" && Object.keys(node).length > 1) byId.set(node["@id"], node);
      if (isPosting(node)) postings.push(node);
      else for (const child of Object.values(node)) if (typeof child === "object") queue.push(child);
    }
  }
  return { postings, byId };
}

const EMPLOYMENT: Record<string, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACTOR: "Contract",
  CONTRACT: "Contract",
  TEMPORARY: "Temporary",
  INTERN: "Internship",
  INTERNSHIP: "Internship",
  VOLUNTEER: "Volunteer",
  PER_DIEM: "Per day",
  OTHER: "",
};

function readLocation(posting: Json): string | null {
  const places = list(posting.jobLocation).map((place) => {
    if (!isObject(place)) return stated(place);
    const address = place.address ?? place.name;
    if (!isObject(address)) return stated(address);
    const country = isObject(address.addressCountry) ? address.addressCountry.name : address.addressCountry;
    const parts = [address.addressLocality, address.addressRegion, country].map((p) => stated(p)).filter((p) => p !== null);
    // City states give "Singapore, Singapore".
    return [...new Set(parts.flatMap((p) => p.split(/,\s/)))].join(", ") || null;
  });
  if (list(posting.jobLocationType).some((t) => typeof t === "string" && /telecommute/i.test(t))) places.push("Remote");
  return stated([...new Set(places.filter((p) => p !== null))].slice(0, 6).join("; "));
}

function readSalary(posting: Json): string | null {
  const base = list(posting.baseSalary)[0];
  if (!isObject(base)) return stated(base);
  const value = isObject(base.value) ? base.value : { value: base.value, minValue: base.minValue, maxValue: base.maxValue };
  const amount = (v: unknown) => {
    const n = typeof v === "string" ? Number(v.replace(/,/g, "")) : v;
    if (typeof n === "number" && Number.isFinite(n)) return n > 0 ? n.toLocaleString("en-GB") : null;
    return stated(v, 60);
  };
  const [low, high] = [amount(value.minValue), amount(value.maxValue)];
  const figure = low && high && low !== high ? `${low} to ${high}` : (amount(value.value) ?? (low === high ? low : low ? `from ${low}` : high && `up to ${high}`));
  if (!figure) return null;
  const unit = stated(value.unitText ?? base.unitText, 20);
  return [stated(base.currency ?? value.currency, 10), figure, unit && `per ${unit.toLowerCase()}`].filter(Boolean).join(" ");
}

export function readPosting(posting: Json, byId: Map<string, Json>, timeZone: string): JobDraft {
  const org = list(posting.hiringOrganization)[0];
  const resolved = isObject(org) && !org.name && typeof org["@id"] === "string" ? (byId.get(org["@id"]) ?? org) : org;
  const types = list(posting.employmentType).flatMap((t) => (typeof t === "string" ? t.split(",") : []));
  const date = (v: unknown) => (typeof v === "string" ? parseStatedDate(v) : null);
  return {
    title: stated(posting.title ?? posting.name),
    company: stated(isObject(resolved) ? resolved.name : resolved),
    location: readLocation(posting),
    employmentType: stated([...new Set(types.map((t) => EMPLOYMENT[t.trim().toUpperCase().replace(/[\s-]+/g, "_")] ?? t.trim()))].filter(Boolean).join(", ")),
    salary: readSalary(posting),
    postedOn: date(posting.datePosted),
    deadline: typeof posting.validThrough === "string" ? closingDay(posting.validThrough, timeZone) : null,
    description: typeof posting.description === "string" ? htmlToText(posting.description).slice(0, MAX_DESCRIPTION) : "",
  };
}

const LABELS: [keyof Details, string][] = [
  ["title", "job title|position title|position|role|title|posisi|jabatan|judul pekerjaan"],
  ["company", "company|company name|employer|organi[sz]ation|perusahaan|nama perusahaan"],
  ["location", "location|locations|location\\(s\\)|job location|job location\\(s\\)|work location|office location|lokasi|lokasi kerja|penempatan|lokasi penempatan"],
  ["employmentType", "employment type|job type|contract type|type of employment|jenis pekerjaan|tipe pekerjaan|status kerja"],
  ["salary", "salary|salary range|compensation|gaji|kisaran gaji"],
  ["postedOn", "posted|posted on|date posted|posting date|tanggal posting|diposting|tanggal tayang"],
  [
    "deadline",
    "deadline|application deadline|closing date|application closing date|closes|closes on|closing on|apply by|apply before|applications close|last date to apply|batas akhir|batas akhir lamaran|batas lamaran|batas waktu|batas waktu lamaran|batas pendaftaran|tenggat|tenggat lamaran|ditutup|lamaran ditutup",
  ],
];
const LABEL_LINES = LABELS.map(([key, names]) => [key, new RegExp(`^(?:[-•*]\\s?)?(?:${names})\\s?[:：]\\s?(.*)$`, "i")] as const);

/** Only values written behind a clear label, such as "Company: Acme". Two different values for one label give null. */
function readLabels(text: string): Details {
  const lines = text.split("\n").slice(0, 4000);
  const found = new Map<keyof Details, Set<string>>();
  const match = (line: string) => {
    if (line.length > 260) return null;
    for (const [key, pattern] of LABEL_LINES) {
      const value = pattern.exec(line)?.[1];
      if (value !== undefined) return { key, value };
    }
    return null;
  };
  lines.forEach((line, i) => {
    const hit = match(line);
    if (!hit) return;
    const next = lines[i + 1] ?? "";
    const value = hit.value || (next && !next.endsWith(":") && !match(next) ? next : "");
    const kept = hit.key === "postedOn" || hit.key === "deadline" ? parseStatedDate(value) : stated(value, 120);
    if (kept) found.set(hit.key, (found.get(hit.key) ?? new Set()).add(kept));
  });
  const details = { ...NOTHING };
  for (const [key, values] of found) if (values.size === 1) details[key] = [...values][0]!;
  return details;
}

export function parseJobText(text: string): JobDraft {
  const description = tidyParagraphs(text).slice(0, MAX_DESCRIPTION);
  return { ...readLabels(description), description };
}

const same = (a: string | null, b: string | null) => a !== null && b !== null && a.toLowerCase() === b.toLowerCase();

export function choosePosting(postings: Json[], page: PageContent, url?: string): Json | null {
  if (postings.length <= 1) return postings[0] ?? null;
  // A list of jobs. Take one only when the page itself is clearly about it.
  const h1 = page.headings.find((h) => h.level === 1)?.text ?? null;
  const about = postings.filter((p) => (url && p.url === url) || same(stated(p.title), h1));
  return about.length === 1 ? about[0]! : null;
}

const GENERIC = /^(careers?|jobs?|job (details?|description|openings?|search)|vacanc(y|ies)|current openings|join us|work with us|home|menu|apply( now)?|lowongan( kerja)?|karir|karier)$/i;

export type PageProblem = "wall" | "empty" | "several_jobs";

/** Many boards put the application form under the job. Its questions are not part of the posting. */
function withoutForm(text: string): string {
  const at = text.search(/\n(apply (for|to) this (job|position|role)|submit (your|an) application|voluntary self[- ]identification)\n/i);
  return at > 500 ? text.slice(0, at).trim() : text;
}

/** Reads a job page: structured data first, then clear labels, then headings. */
export function parseJobPage(html: string, url?: string, timeZone = "UTC"): { draft: JobDraft; problem: PageProblem | null } {
  const page = readHtml(html);
  const { postings, byId } = findPostings(page.jsonLd);
  const posting = choosePosting(postings, page, url);
  const structured = posting && readPosting(posting, byId, timeZone);
  const text = withoutForm(page.text.slice(0, MAX_DESCRIPTION));
  const labelled = readLabels(text);
  const heading = page.headings.find((h) => h.level === 1 && !GENERIC.test(h.text)) ?? page.headings.find((h) => !GENERIC.test(h.text));
  const pageTitle = stated(heading?.text) ?? (page.title && !GENERIC.test(page.title) ? stated(page.title) : null);
  const draft: JobDraft = {
    title: structured?.title ?? labelled.title ?? pageTitle,
    company: structured?.company ?? labelled.company,
    location: structured?.location ?? labelled.location,
    employmentType: structured?.employmentType ?? labelled.employmentType,
    salary: structured?.salary ?? labelled.salary,
    postedOn: structured?.postedOn ?? labelled.postedOn,
    deadline: structured?.deadline ?? labelled.deadline,
    description: structured?.description || text,
  };
  if (structured?.description) return { draft, problem: null };
  const wall =
    text.length < 2500 &&
    (page.hasPassword ||
      /just a moment|attention required|access denied|verify (that )?you are (a )?human|are you a robot|unusual traffic|complete the captcha|enable javascript and cookies|security check/i.test(`${page.title}\n${text}`));
  if (wall) return { draft, problem: "wall" };
  if (postings.length > 1 && !posting) return { draft, problem: "several_jobs" };
  return { draft, problem: text.length < 200 ? "empty" : null };
}
