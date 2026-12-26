import { MARKETS } from "@/lib/domain/mobility";

/** ISO 3166-1 alpha-2. */
const CODES =
  "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PS PT PW PY QA RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VN VU WS XK YE ZA ZM ZW".split(
    " ",
  );
const known = new Set(CODES);
const names = new Intl.DisplayNames("en", { type: "region" });

export const isCountryCode = (code: string) => known.has(code);

/** The name for an ISO code. Feeds can name a country outside our list, or something that is no country. */
export function countryName(code: string): string {
  if (Object.hasOwn(MARKETS, code)) return MARKETS[code as keyof typeof MARKETS];
  try {
    return names.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Call this on the server and pass the result down: two browsers can spell a country differently. */
export const countryOptions = () => CODES.map((code) => ({ code, name: countryName(code) })).sort((a, b) => a.name.localeCompare(b.name, "en"));
