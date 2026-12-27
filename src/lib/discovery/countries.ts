import { MARKETS } from "@/lib/domain/mobility";
import { normalise } from "@/lib/jobs/text";
import type { FeedPlace } from "./types";

/*
 * Reads countries out of location text such as "London, UK; Remote (Germany)". A country is only given when the
 * text names it, or names one of its large cities and nothing in the same place points elsewhere.
 */

/** Other spellings, and parts of a country that job posts use in its place. */
const ALIASES: Record<string, string[]> = {
  GB: ["uk", "u k", "great britain", "britain", "england", "scotland", "wales", "northern ireland"],
  US: ["usa", "us", "u s", "u s a", "united states of america"],
  AE: ["uae"],
  NL: ["the netherlands", "holland", "nederland"],
  CZ: ["czech republic", "czechia"],
  DE: ["deutschland"],
  ES: ["espana"],
  IT: ["italia"],
  AT: ["osterreich"],
  CH: ["schweiz", "suisse"],
  BE: ["belgique", "belgie"],
  PL: ["polska"],
  AU: ["new south wales", "queensland", "tasmania"],
  IE: ["republic of ireland", "eire"],
  HK: ["hong kong sar"],
  // Not markets, but a feed that names them must not be read as a market whose name is part of theirs.
  TT: ["trinidad and tobago", "port of spain"],
  TR: ["turkey", "turkiye"],
  VN: ["viet nam"],
  KR: ["korea", "korea republic of", "republic of korea"],
  TW: ["taiwan province of china"],
  RU: ["russian federation"],
};
/** Large cities in the markets. A name shared with a large place elsewhere is settled by the rest of the text. */
const CITIES: Record<string, string> = {
  ID: "jakarta surabaya bandung bali denpasar medan semarang yogyakarta tangerang bekasi depok bogor makassar batam cikarang palembang balikpapan",
  MY: "kuala_lumpur petaling_jaya penang johor_bahru cyberjaya selangor subang_jaya shah_alam bayan_lepas",
  GB: "london manchester birmingham edinburgh glasgow bristol leeds liverpool nottingham sheffield cardiff belfast southampton oxford newcastle_upon_tyne milton_keynes",
  IE: "dublin cork galway limerick",
  DE: "berlin munich munchen hamburg frankfurt cologne koln dusseldorf stuttgart leipzig dortmund bonn",
  NL: "amsterdam rotterdam the_hague den_haag utrecht eindhoven",
  FR: "paris lyon marseille toulouse bordeaux nantes lille",
  ES: "madrid barcelona valencia seville malaga bilbao",
  IT: "milan milano rome roma turin torino bologna",
  BE: "brussels bruxelles antwerp antwerpen ghent",
  SE: "stockholm gothenburg goteborg malmo",
  DK: "copenhagen kobenhavn aarhus",
  FI: "helsinki espoo",
  PL: "warsaw warszawa krakow wroclaw gdansk poznan",
  PT: "lisbon lisboa porto",
  AT: "vienna wien graz",
  CZ: "prague praha brno",
  CH: "zurich geneva basel lausanne zug",
  AU: "sydney melbourne brisbane perth adelaide canberra",
  NZ: "auckland wellington christchurch",
  JP: "tokyo osaka",
  AE: "dubai abu_dhabi",
  CA: "toronto vancouver montreal calgary ottawa",
  US: "new_york san_francisco chicago boston seattle los_angeles austin denver atlanta washington_dc",
};
const US_STATES =
  "alabama alaska arizona arkansas california colorado connecticut delaware florida georgia hawaii idaho illinois indiana iowa kansas kentucky louisiana maine maryland massachusetts michigan minnesota mississippi missouri montana nebraska nevada new_hampshire new_jersey new_mexico new_york north_carolina north_dakota ohio oklahoma oregon pennsylvania rhode_island south_carolina south_dakota tennessee texas utah vermont virginia washington west_virginia wisconsin wyoming";
const US_CODES = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC";
const CA_PROVINCES = "ontario quebec british_columbia alberta manitoba saskatchewan nova_scotia new_brunswick";
const CA_CODES = "ON QC BC AB MB SK NS NB";

const words = (s: string) => s.split(" ").map((w) => w.replaceAll("_", " "));
const cityOf = new Map(Object.entries(CITIES).flatMap(([code, list]) => words(list).map((city) => [city, code] as const)));
const usStates = new Set(words(US_STATES));
const usCodes = new Set(words(US_CODES));
const caProvinces = new Set(words(CA_PROVINCES));
const caCodes = new Set(words(CA_CODES));

/** Every country's English name. "Georgia" is left out, because in job posts it is nearly always the US state. */
const names = new Map<string, string>();
{
  const english = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
  for (let a = 65; a <= 90; a++)
    for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      // Old codes such as DD and CS stand for a present country under another code.
      const present = Intl.getCanonicalLocales(`und-${code}`)[0] === `und-${code}`;
      const name = present && !/^(EU|EZ|UN|ZZ|XA|XB|QO|GE)$/.test(code) ? english.of(code) : undefined;
      if (name) names.set(normalise(name), code);
    }
  for (const [code, name] of Object.entries(MARKETS)) names.set(normalise(name), code);
  for (const [code, list] of Object.entries(ALIASES)) for (const name of list) names.set(name, code);
}
/** Names looked for inside longer text such as "Remote Germany". Only the markets, longest first. */
const inside = [...names].filter(([name, code]) => code in MARKETS && name.length > 1).sort((a, b) => b[0].length - a[0].length);

/** The ISO code for a country name or code a feed gives, or null. */
export function toCountryCode(value: string | null | undefined): string | null {
  const text = value?.trim() ?? "";
  if (/^[a-z]{2}$/i.test(text)) return text.toUpperCase() === "UK" ? "GB" : text.toUpperCase();
  return names.get(normalise(text)) ?? null;
}

function countriesInPlace(place: string): string[] {
  const tokens = place.split(/[,()/:–—-]+/).map((t) => t.trim()).filter(Boolean);
  const named = new Set<string>();
  const cities = new Set<string>();
  let region: string | null = null;
  const codes: string[] = [];
  for (const token of tokens) {
    // "US" and "UK" are countries, "us" is a word.
    if (/^[A-Z]{2}$/.test(token) && token !== "UK" && token !== "US") {
      codes.push(token);
      continue;
    }
    let rest = ` ${normalise(token)} `;
    const exact = names.get(rest.trim());
    if (exact) named.add(exact);
    else if (usStates.has(rest.trim())) region = "US";
    else if (caProvinces.has(rest.trim())) region = "CA";
    if (cityOf.has(rest.trim())) cities.add(cityOf.get(rest.trim())!);
    if (exact) continue;
    for (const [name, code] of inside) {
      if (!rest.includes(` ${name} `) || (name === "us" && !/\bUS\b/.test(token)) || /\bnew england\b/.test(rest)) continue;
      named.add(code);
      rest = rest.replace(` ${name} `, " ");
    }
    for (const [city, code] of cityOf) if (rest.includes(` ${city} `)) cities.add(code);
  }
  if (named.size) return [...named];
  // "Berlin, DE" is Germany and "Wilmington, DE" is Delaware. The city decides, and without one a US state is likelier.
  const agreed = codes.filter((c) => cities.has(c));
  if (agreed.length) return agreed;
  if (region) return [region];
  if (tokens.length > 1 && codes.some((c) => caCodes.has(c))) return ["CA"];
  if (tokens.length > 1 && codes.some((c) => usCodes.has(c))) return ["US"];
  return [...cities];
}

/** Every country the text names, in order. */
export function countriesFromText(text: string): string[] {
  // "Berlin, Germany or Remote" and "Paris; London" are separate places. So is each item of a plain list of cities.
  const places = text.split(/[;|•\n]|\s+(?:or|OR|and|&)\s+/).filter((p) => p.trim());
  return [...new Set(places.flatMap(countriesInPlace))];
}

/**
 * The markets a sentence names. For prose, where "(SC)" is a clearance and not South Carolina, so neither short codes
 * nor cities count.
 */
export function marketsIn(sentence: string): string[] {
  let rest = ` ${normalise(sentence)} `;
  const found = new Set<string>();
  for (const [name, code] of inside) {
    if (!rest.includes(` ${name} `) || (name === "us" && !/\bUS\b/.test(sentence))) continue;
    found.add(code);
    rest = rest.replaceAll(` ${name} `, " ");
  }
  return [...found];
}

/** The feed's own country field first, then the location text. */
export const countriesOf = (places: FeedPlace[]): string[] => [...new Set(places.flatMap((p) => toCountryCode(p.country) ?? countriesFromText(p.text)))];

/** A country the person typed, as a code. */
export const declaredCode = (typed: string): string | null => toCountryCode(typed) ?? countriesFromText(typed)[0] ?? null;

const display = new Intl.DisplayNames(["en"], { type: "region", fallback: "code" });
const WITH_THE = new Set(["GB", "NL", "AE", "US", "PH"]);
export const countryLabel = (code: string): string => (code in MARKETS ? MARKETS[code as keyof typeof MARKETS] : (display.of(code) ?? code));
/** For use after "in": "the United Kingdom", "Singapore". */
export const inCountry = (code: string): string => `${WITH_THE.has(code) ? "the " : ""}${countryLabel(code)}`;
