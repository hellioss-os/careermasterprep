import { normalise } from "@/lib/jobs/text";
import { toCountryCode } from "./countries";

/*
 * When two records are the same vacancy. It is better to show one vacancy twice than to hide a second one, so every part
 * has to agree: the employer, the whole title with its intake year, the country, and the city where both give one.
 */

/** Names one employer goes by. The first is the key, the others are in the form that `normalise` gives. */
const BRANDS: string[][] = [
  ["pwc", "pricewaterhousecoopers", "price waterhouse coopers", "pwc strategy", "strategy pwc"],
  ["ey", "ernst young", "ernst and young", "ey parthenon", "ey gds"],
  ["bcg", "boston consulting group", "boston consulting group bcg", "bcg boston consulting group", "the boston consulting group"],
  ["mckinsey", "mckinsey company", "mckinsey and company"],
  ["bain", "bain company", "bain and company"],
  ["deloitte", "deloitte touche tohmatsu", "deloitte consulting", "monitor deloitte", "deloitte southeast asia"],
  ["kearney", "a t kearney", "at kearney"],
  ["lek", "l e k consulting", "lek consulting", "l e k"],
  ["roland berger", "roland berger strategy consultants"],
  ["alvarez marsal", "alvarez and marsal", "a m"],
  ["procter gamble", "procter and gamble", "p g", "pg"],
  ["jpmorgan", "jpmorganchase", "jpmorgan chase", "jpmorgan chase co", "j p morgan", "jp morgan"],
  ["hsbc", "the hongkong and shanghai banking"],
  ["dbs", "dbs bank"],
  ["ocbc", "ocbc bank", "oversea chinese banking"],
  ["uob", "united overseas bank"],
  ["loreal", "l oreal"],
  ["johnson johnson", "johnson and johnson", "j j"],
  ["sp global", "s p global", "s and p global"],
  ["gojek tokopedia", "goto", "goto gojek tokopedia", "goto group"],
  ["accenture", "accenture strategy", "accenture southeast asia"],
  ["simon kucher", "simon kucher partners"],
  ["wtw", "willis towers watson"],
];
const brandOf = new Map(BRANDS.flatMap(([key, ...names]) => [key!, ...names].map((n) => [n, key!] as const)));

const LEGAL = new Set("pt tbk cv ltd limited pte pty plc inc incorporated llc llp lp gmbh mbh ag kg se bv nv sa sas sarl srl spa ab as oy aps kk co corp corporation company persero sdn bhd berhad".split(" "));
/** Left alone these say nothing about which company it is: "Bank Indonesia" is not "Bank". */
const GENERIC = new Set("bank air group the national sea central royal capital university embassy ministry consulting international global".split(" "));

/** One value for every way an employer writes its name in one country. Its country is compared on its own. */
export function companyKey(name: string): string {
  const known = (words: string[]) => brandOf.get(words.join(" "));
  let words = normalise(name).split(" ").filter(Boolean);
  const direct = known(words);
  if (direct) return direct;
  while (words.length > 1 && LEGAL.has(words[0]!)) words = words.slice(1);
  // "Unilever Indonesia Tbk", "KPMG in Singapore", "Contoh (UK) Ltd"
  for (;;) {
    const last = words.at(-1) ?? "";
    const cut = LEGAL.has(last) || last === "uk" || (last.length > 3 && toCountryCode(last)) ? 1 : toCountryCode(words.slice(-2).join(" ")) ? 2 : 0;
    const rest = words.slice(0, words.length - cut);
    if (rest.length > 1 && rest.at(-1) === "in") rest.pop();
    if (!cut || !rest.length || (rest.length === 1 && GENERIC.has(rest[0]!)) || /^(of|for)$/.test(rest.at(-1)!)) break;
    words = rest;
  }
  return known(words) ?? words.join(" ");
}

/** Other spellings to look for when a person types one of them. */
export function companySpellings(typed: string): string[] {
  const key = brandOf.get(normalise(typed));
  const all = key ? BRANDS.find((b) => b[0] === key)! : [];
  // One or two letters would match inside other names.
  return [...new Set([typed.trim(), ...all.filter((n) => n.length > 2)])];
}

const CONSULTING_FIRMS = new Set(["bcg", "mckinsey", "bain", "kearney", "lek", "roland berger", "alvarez marsal", "simon kucher", "oliver wyman", "kpmg", "deloitte", "pwc", "ey", "accenture", "capgemini invent", "zs", "zs associates", "occ strategy consultants", "arthur d little", "protiviti", "fti consulting", "analysys mason", "ycp", "ycp solidiance", "redseer", "strategy", "teneo", "berkeley partnership", "newton", "newton europe", "baringa", "partners in performance", "nous group"]);
export const isConsultingFirm = (company: string) => CONSULTING_FIRMS.has(companyKey(company));

const SAME_WORD: Record<string, string> = {
  programme: "program", programmes: "program", programs: "program", scheme: "program", graduates: "graduate", grad: "graduate", analysts: "analyst", consultants: "consultant", associates: "associate",
  internship: "intern", internships: "intern", interns: "intern", magang: "intern", jr: "junior", mgmt: "management", trainees: "trainee", organisation: "organization", organisational: "organizational",
};
const NO_MEANING = new Set("a an and of the for in at to with or on dan di untuk full time fulltime permanent hybrid remote onsite m f d w x h all genders job role position vacancy lowongan kerja intake cohort start".split(" "));

/** The words of a title in one order, without codes, places and filler. Years and months stay, because an intake is a vacancy of its own. */
export function titleKey(title: string, place: { location: string | null; countries: string[] }): string {
  // "(m/w/d)", "Req ID: 998877", "R-12345"
  const plain = title.replace(/\((?:[mwfdxh]|all genders)(?:\s*[/|,]\s*[a-z*]+)+\)/gi, " ").replace(/\b(?:req(?:uisition)?|job|ref(?:erence)?)\.?\s*(?:id|no|number)?\s*[:#]?\s*[a-z]{0,3}-?\d{3,}\b/gi, " ").replace(/\b[a-z]{1,4}-\d{3,}\b|\b[a-z]{1,3}\d{4,}\b/gi, " ");
  const here = new Set(placeWords(place.location));
  const words = normalise(plain)
    .split(" ")
    .map((w) => SAME_WORD[w] ?? w)
    .filter((w) => {
      if (!w || NO_MEANING.has(w) || here.has(w)) return false;
      // The country is compared on its own, so a title may name it or not.
      if (place.countries.includes(toCountryCode(w.length > 2 || w === "uk" ? w : "") ?? "-")) return false;
      return !/\d/.test(w) || /^(20\d\d|\d{1,2})$/.test(w);
    });
  return [...new Set(words)].sort().join(" ");
}

const REGIONS = /\b(greater|metropolitan|area|region|city of|kota|kabupaten|county|province|state|central|central business district|cbd|dki|raya)\b/g;
const WIDE = new Set("england scotland wales remote hybrid onsite nationwide multiple locations various new south north east west selatan utara barat timur pusat nsw vic qld wa act".split(" "));
/** The words that name a city, without its country, region and postcode. Empty when only a country is given. */
function placeWords(location: string | null): string[] {
  return (location ?? "")
    .split(/[;,/|()]| - /)
    .map((part) => normalise(part).replace(REGIONS, " ").trim().replace(/\s+/g, " "))
    .filter((part) => part && !(part.length > 2 && toCountryCode(part)) && part !== "uk")
    .flatMap((part) => part.split(" "))
    .filter((w) => w.length > 2 && !WIDE.has(w) && !/\d/.test(w));
}

export type Vacancy = {
  id: string;
  company: string;
  title: string;
  location: string | null;
  countries: string[];
  /** Records of one source are separate vacancies, because the source itself lists them apart. */
  source: string;
  /** 0 is the employer's own page, 1 a feed, 2 a feed of many employers, 3 a search result. */
  rank: number;
  open: boolean;
  firstSeen: number;
};

/** The city agrees, or one of the two gives none. */
function samePlace(a: Vacancy, b: Vacancy): boolean {
  if (!a.countries.some((c) => b.countries.includes(c))) return false;
  const [mine, theirs] = [placeWords(a.location), placeWords(b.location)];
  return !mine.length || !theirs.length || mine.some((w) => theirs.includes(w));
}

/**
 * For every record, the one that stands for its vacancy, or null when it is that record. Only open records lead. A closed
 * one points to the open one that is left, so that what a person saved or dismissed stays with the vacancy.
 */
export function findLeaders(records: Vacancy[]): Map<string, string | null> {
  const groups = new Map<string, Vacancy[]>();
  const leaders = new Map<string, string | null>(records.map((r) => [r.id, null]));
  for (const r of records) {
    const company = companyKey(r.company);
    const title = titleKey(r.title, r);
    if (!company || !title || !r.countries.length) continue;
    const key = `${company}|${title}`;
    const group = groups.get(key);
    if (group) group.push(r);
    else groups.set(key, [r]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const order = group.sort((a, b) => Number(b.open) - Number(a.open) || a.rank - b.rank || a.firstSeen - b.firstSeen || (a.id < b.id ? -1 : 1));
    const heads: Vacancy[] = [];
    for (const r of order) {
      // A board that shows the same role under two numbers has posted it again. A feed or an employer has not.
      const fits = heads.filter((h) => samePlace(h, r) && (h.source !== r.source || r.rank === 3));
      // A record without a city that fits vacancies in two cities could be either of them.
      const head = fits.length > 1 && !placeWords(r.location).length && new Set(fits.map((h) => placeWords(h.location).join())).size > 1 ? undefined : fits[0];
      if (head) leaders.set(r.id, head.id);
      else if (r.open) heads.push(r);
    }
  }
  return leaders;
}

const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "Management Consulting - Bristol" and "Management Consulting - Leeds" are one role in two cities. Only a place the vacancy itself names is taken off, and only from the end. */
export function titleWithoutPlace(title: string, location: string | null): string {
  for (const place of new Set((location ?? "").split(/[;,]/).map((p) => p.trim()).filter((p) => p.length >= 3))) {
    const shorter = title.replace(new RegExp(`\\s*(?:[-–—|,]\\s*${escaped(place)}|\\(${escaped(place)}\\))\\s*$`, "i"), "").trim();
    if (shorter && shorter !== title) return shorter;
  }
  return title;
}
