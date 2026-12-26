import { normalise } from "./text";

/** Names, nationalities and large cities. Only used to compare what a post says with what the person declared. */
const COUNTRIES: Record<string, { names: RegExp; cities?: RegExp }> = {
  Indonesia: { names: /\bindonesians?\b|\bindonesia\b|\bWNI\b/i, cities: /\b(jakarta|surabaya|bandung|bali|denpasar|medan|semarang|yogyakarta|tangerang|bekasi|depok|bogor|makassar|batam|cikarang)\b/i },
  Singapore: { names: /\bsingapore(an)?s?\b/i },
  Malaysia: { names: /\bmalaysian?s?\b/i, cities: /\b(kuala lumpur|petaling jaya|penang|johor bahru)\b/i },
  Thailand: { names: /\bthai(land)?\b/i, cities: /\bbangkok\b/i },
  Vietnam: { names: /\bviet ?nam(ese)?\b/i, cities: /\b(hanoi|ho chi minh)\b/i },
  Philippines: { names: /\bphilippines?\b|\bfilipinos?\b/i, cities: /\b(manila|makati|taguig)\b/i },
  Australia: { names: /\baustralian?s?\b/i, cities: /\b(sydney|melbourne|brisbane|perth|canberra)\b/i },
  "New Zealand": { names: /\bnew zealand(ers?)?\b/i, cities: /\b(auckland|wellington)\b/i },
  "United Kingdom": { names: /\bunited kingdom\b|\bUK\b|\bU\.K\.|\bbritish\b|\bbritain\b|\bengland\b/i, cities: /\b(london|manchester|birmingham|edinburgh)\b/i },
  "United States": { names: /\bunited states\b|\bUSA\b|\bU\.S\.(A\.)?|\bamerican\b/i, cities: /\b(new york|san francisco|chicago|boston|seattle|los angeles|austin)\b/i },
  Canada: { names: /\bcanad(a|ians?)\b/i, cities: /\b(toronto|vancouver|montreal)\b/i },
  India: { names: /\bindia(ns?)?\b/i, cities: /\b(mumbai|bengaluru|bangalore|new delhi|gurgaon|gurugram|hyderabad)\b/i },
  Japan: { names: /\bjapan\b/i, cities: /\b(tokyo|osaka)\b/i },
  "South Korea": { names: /\b(south )?korea\b/i, cities: /\bseoul\b/i },
  China: { names: /\bchina\b/i, cities: /\b(beijing|shanghai|shenzhen|guangzhou)\b/i },
  "Hong Kong": { names: /\bhong kong\b/i },
  Taiwan: { names: /\btaiwan\b/i, cities: /\btaipei\b/i },
  Germany: { names: /\bgermany\b/i, cities: /\b(berlin|munich|frankfurt|hamburg)\b/i },
  France: { names: /\bfrance\b/i, cities: /\bparis\b/i },
  Netherlands: { names: /\bnetherlands\b/i, cities: /\b(amsterdam|rotterdam|the hague)\b/i },
  "United Arab Emirates": { names: /\bunited arab emirates\b|\bUAE\b|\bemirati/i, cities: /\b(dubai|abu dhabi)\b/i },
};

/** Every country named in the text, or that one of its cities belongs to. */
export function countriesIn(text: string): string[] {
  const found = Object.entries(COUNTRIES).filter(([, c]) => c.names.test(text) || c.cities?.test(text)).map(([name]) => name);
  // "US" as a word is only the country in capitals: "join us" is not.
  if (/\bUS\b/.test(text) && !found.includes("United States")) found.push("United States");
  return found;
}

/** The list name for a country the person typed, or their own spelling when it is not on the list. */
export const countryName = (typed: string) => countriesIn(typed)[0] ?? typed.trim();

/** Countries in the text, including any the person declared that the list above does not know. */
export function countriesNamed(text: string, declared: string[]): string[] {
  const known = countriesIn(text);
  const words = ` ${normalise(text)} `;
  return [...new Set([...known, ...declared.filter((d) => normalise(d) && words.includes(` ${normalise(d)} `)).map(countryName)])];
}
