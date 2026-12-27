import { daysBetween } from "@/lib/dates";
import { decodeEntities, readHtml } from "@/lib/jobs/html";
import { choosePosting, findPostings, isObject, list, parseJobText, readPosting, stated, type Json } from "@/lib/jobs/parse";
import { countryLabel } from "./countries";
import type { FeedPlace } from "./types";

/** One vacancy as its own page states it. Null means the page did not say. */
export type JobPage = {
  title: string;
  company: string | null;
  places: FeedPlace[];
  employmentType: string | null;
  department: string | null;
  postedOn: string | null;
  /** The last day it is open, as the page's data has it. See `statedDeadline`. It can be in the past: some sites leave a page up. */
  deadline: string | null;
  description: string;
  url: string;
};

/** Career systems fill in half a year or more when the employer set no last day. Such a date is no deadline to show anyone. */
const FILLED_IN_DAYS = 180;
export const statedDeadline = ({ postedOn, deadline }: Pick<JobPage, "postedOn" | "deadline">): string | null =>
  deadline && postedOn && daysBetween(postedOn, deadline) >= FILLED_IN_DAYS ? null : deadline;

/** "…until 11:59:59PM on the day BEFORE the listed job posting end date." */
const DAY_BEFORE = /\bon the day before the (listed )?(job )?posting end date\b/i;
const dayBefore = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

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
  const draft = readPosting(once(posting), byId, "UTC");
  // Some templates put the title above the marked part of the page. Then the main heading is the title.
  const main = page.headings.filter((h) => h.level === 1);
  draft.title ??= main.length === 1 ? stated(main[0]!.text) : null;
  if (!draft.title || draft.description.length < LEAST_TEXT) return null;
  // The description itself can speak of roles that "are filled", so only the page around it counts.
  const at = page.text.indexOf(draft.description.slice(0, 60));
  if (EXPIRED.test(page.text.slice(0, at === -1 ? 600 : Math.min(at, 2000)))) return null;
  return {
    title: draft.title.replace(/[\s|–-]+$/, "").slice(0, 300),
    company: draft.company,
    places: placesOf(posting) ?? labelledPlace(before(page.text, draft.description)),
    employmentType: draft.employmentType,
    department: stated(list(posting.occupationalCategory).filter((v) => typeof v === "string").join(", ")),
    postedOn: draft.postedOn,
    deadline: draft.deadline && DAY_BEFORE.test(page.text + draft.description) ? dayBefore(draft.deadline) : draft.deadline,
    description: inLines(draft.description),
    url,
  };
}

/** True when a page says in words that its vacancy is over. A page that says nothing, or shows a challenge, does not. */
export const saysExpired = (html: string): boolean => EXPIRED.test(readHtml(html).text.slice(0, 2000));

const HEADINGS =
  "(?:Key |Main |Minimum |Basic |Preferred |Required |Desired |Core |Your |Job )?(?:Responsibilities|Requirements|Qualifications|Accountabilities|Duties|Competencies)|What (?:You|you)(?:['’]ll| Will| will| Need| need| Bring| bring)|Who (?:You|you) (?:Are|are)|About (?:Us|us|You|you|The Role|the role|the team)|Skills and Experience|Job Description|Travel Requirements|Available for Work Visa Sponsorship|Job Posting End Date|Work Requirements";
/** Some systems publish a whole vacancy as one line. The rules, and the reader, need to see where a part begins. */
export function inLines(text: string): string {
  if (text.length < 600 || (text.match(/\n/g)?.length ?? 0) * 700 > text.length) return text;
  return text
    .replace(/[ \t]+[•●▪◦‣·][ \t]*/g, "\n- ")
    .replace(/([.:;])[ \t]*[•●▪◦‣·*][ \t]+/g, "$1\n- ")
    .replace(new RegExp(`[ \\t]+((?:${HEADINGS})\\b)`, "g"), "\n$1")
    .replace(/([a-z\d)%][.!?])(?=[A-Z][a-z])/g, "$1\n");
}

/** A page can mark its title twice, once for wide and once for narrow screens, and its text in several parts. */
function once(posting: Json): Json {
  const texts = [...new Set(list(posting.description).filter((d) => typeof d === "string"))];
  return { ...posting, title: list(posting.title)[0], datePosted: list(posting.datePosted)[0], validThrough: list(posting.validThrough)[0], description: texts.join("<br><br>") };
}

/** Career systems that fill in every part of an address write words such as these for a part they do not know. */
const part = (value: unknown) => {
  const text = stated(value);
  return text && !/^(unavailable|other|various|multiple locations)$/i.test(text) ? text : null;
};
/** "Issy-les-Moulineaux, FR, 92130": place, region when there is one, country, postcode when there is one. */
/** Also "SG, 048583", where the country is all there is before the postcode. */
const COUNTRY_LAST = /(?:^|,\s*)([A-Z]{2,3})(?:,\s*[\w -]*\d[\w -]*)?$/;
const THREE_LETTERS: Record<string, string> = Object.fromEntries(
  "IDN ID,SGP SG,MYS MY,GBR GB,IRL IE,DEU DE,NLD NL,FRA FR,ESP ES,ITA IT,BEL BE,SWE SE,DNK DK,FIN FI,POL PL,PRT PT,AUT AT,CZE CZ,LUX LU,CHE CH,AUS AU,NZL NZ,JPN JP,HKG HK,ARE AE,CAN CA,USA US,CHN CN,IND IN,PHL PH,THA TH,VNM VN,TWN TW,KOR KR"
    .split(",")
    .map((pair) => pair.split(" ")),
);
const lastCountry = (text: string): string | null => {
  const code = /^[A-Z]{2}$/.test(text) ? text : COUNTRY_LAST.exec(text)?.[1];
  return code ? (code.length === 2 ? code : (THREE_LETTERS[code] ?? null)) : null;
};

/** "SG, 048583" names nothing but the country, so people get to read its name. */
const written = (text: string): FeedPlace => {
  const country = lastCountry(text);
  return { text: country && /^[A-Z]{2,3}(,[\s\d-]+)?$/.test(text) ? countryLabel(country) : text, country };
};

function placesOf(posting: Json): FeedPlace[] | null {
  const given = list(posting.jobLocation);
  // A page can give its place twice, as data and as words. The data has the country.
  const addresses = (given.some(isObject) ? given.filter(isObject) : given).flatMap((place) => (isObject(place) ? list(place.address ?? place.name) : [place]));
  const places = addresses.flatMap((address): FeedPlace[] => {
    if (!isObject(address)) {
      const text = part(address);
      return text ? [written(text)] : [];
    }
    const country = part(isObject(address.addressCountry) ? address.addressCountry.name : address.addressCountry);
    const town = part(address.addressLocality);
    const region = part(address.addressRegion);
    // Some systems repeat the start of the town as its region, or give a number: "Redcliffe, Redc", "Singapore, 01".
    const odd = region !== null && (/^\d+$/.test(region) || (town !== region && town?.toLowerCase().startsWith(region.toLowerCase())));
    const parts = [town, odd ? null : region, country].filter((p) => p !== null);
    if (parts.length) return [{ text: [...new Set(parts.flatMap((p) => p.split(/,\s*/)))].join(", "), country }];
    const text = part(address.streetAddress);
    return text ? [written(text)] : [];
  });
  const unique = [...new Map(places.map((p) => [`${p.text}|${p.country}`, p])).values()].slice(0, MAX_PLACES);
  return unique.length ? unique : null;
}

/** The page up to the end of the vacancy. What follows is often a list of similar ones, with places of their own. */
const before = (text: string, description: string) => {
  const end = text.indexOf(description.slice(-60));
  return end === -1 ? text : text.slice(0, end + 60);
};
/** The data leaves the place out, and the page names it behind a clear label. */
function labelledPlace(text: string): FeedPlace[] {
  const place = parseJobText(text.replace(/\n+/g, "\n")).location;
  return place ? [{ text: place, country: lastCountry(place) }] : [];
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

/** The vacancy on a SuccessFactors page. Some employers' templates leave out what type of item it is. */
const SHELL = /class\s{0,5}=\s{0,5}["']jobDisplayShell["']/;
/** And some name the place and department only in an attribute of that system. */
const SYSTEM_NAMES: Record<string, string> = { location: "jobLocation", city: "jobLocation", dept: "occupationalCategory" };

/** JobPosting microdata in the shape of JSON-LD, so that one reader serves both. */
function microdataPostings(html: string): Json[] {
  if (!/itemtype\s{0,5}=\s{0,5}["']?https?:\/\/schema\.org\/JobPosting/i.test(html) && !SHELL.test(html)) return [];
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
    if (!/item(prop|scope)|careersite-propertyid/i.test(tag.attrs) || open.length > 100) continue;
    const prop = attribute(tag.attrs, "itemprop") ?? SYSTEM_NAMES[attribute(tag.attrs, "data-careersite-propertyid") ?? ""] ?? null;
    const value = attribute(tag.attrs, "content") ?? (tag.name === "time" ? attribute(tag.attrs, "datetime") : /^(a|link)$/.test(tag.name) ? attribute(tag.attrs, "href") : null);
    if (empty) {
      if (prop && value) give(prop, plainDate(value));
      continue;
    }
    let item: Json | null = null;
    if (attribute(tag.attrs, "itemscope") !== null) {
      item = { "@type": (attribute(tag.attrs, "itemtype") ?? "").trim() };
      if ((/schema\.org\/JobPosting$/i.test(item["@type"] as string) || (!item["@type"] && SHELL.test(tag.attrs))) && found.length < 200) found.push(item);
    }
    open.push({ tag: tag.name, depth: 1, from: tag.end, prop, value, item });
  }
  return found;
}
