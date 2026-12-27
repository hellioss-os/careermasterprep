import { normalise } from "@/lib/jobs/text";
import { countriesFromText } from "./countries";
import { careerStage, familiesOf, inKeptCountry } from "./select";
import type { FeedPlace, Sector } from "./types";

/* What the address of a vacancy says before the page is read. Career systems write the place and the title into it. */

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/** What stays the same when an employer corrects a title, so that a saved vacancy keeps its place. The path when no number is found. */
export function vacancyId(address: string): string {
  const url = new URL(address);
  const parts = url.pathname.split("/").filter(Boolean);
  const last = parts.at(-1) ?? "";
  const asked = ["id", "jobId", "job_id", "pid", "jobid"].map((name) => url.searchParams.get(name)).find((v) => v && /\d/.test(v));
  const id =
    (/\.myworkday(jobs|site)\.com$/.test(url.hostname) && /_([A-Za-z]*[-_]?\d[\w-]*)$/.exec(last)?.[1]) ||
    asked ||
    /^\d{4,}$/.exec(last)?.[0] ||
    // "/job/R172154/Manager-Partner-Excellence" and "/job/563774612942071-consultant-guangzhou"
    /^([A-Za-z_-]{0,40}\d[\w-]*?)(?:-[a-z]{2,}.*)?$/.exec(parts[parts.findIndex((p) => /^jobs?$/i.test(p)) + 1] ?? "")?.[1];
  // Accenture lists a vacancy once for each language, as "R00249196_en".
  return (id ? id.replace(/_[a-z]{2}$/, "") : url.pathname + url.search).slice(0, 300);
}

/** The words of an address: the part after "/job/" when there is one, without numbers that only identify it. */
export function wordsIn(address: string): string {
  const parts = new URL(address).pathname.split("/").filter(Boolean).map(decoded);
  const at = parts.findIndex((p) => /^(jobs?|vacanc(y|ies)|positions?)$/i.test(p));
  return parts
    .slice(at + 1)
    .map((p) => p.replace(/^\d{6,}/, ""))
    .filter((p) => /\p{L}{3}/u.test(p) && !/^([A-Z_]*\d\w*|careers?|jobs?-?details?)$/.test(p))
    .join(" / ")
    .replace(/\.html?$/i, "")
    .replace(/_[A-Za-z]*[-_]?\d[\w-]*$/, "")
    .replace(/[-_+\s]+/g, " ")
    // "Analyst/Consultant" loses its stroke in an address.
    .replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
    // The island is not the programming language.
    .replace(/\b(west|central|east) java\b/gi, "$1 Jawa")
    .trim();
}

/**
 * The place a SuccessFactors address starts with, as in "/job/Hamburg-Transport-Consultant-20457/1379719255/", for pages
 * that do not state one themselves. Null when the words before the title name no country the app knows.
 */
export function placeInAddress(address: string, title: string): FeedPlace | null {
  const words = wordsIn(address);
  const start = normalise(title).slice(0, 15);
  const at = start.length < 5 ? -1 : normalise(words).indexOf(start);
  if (at < 2) return null;
  const text = words.slice(0, at).trim();
  const [country] = countriesFromText(text);
  return country && normalise(words).length === words.length ? { text, country } : null;
}

/** Places outside the countries this app keeps, as addresses name them. Only used to save a request, never to describe a vacancy. */
const ELSEWHERE = new RegExp(
  `\\b(${[
    "india|bengaluru|bangalore|chennai|hyderabad|mumbai|pune|gurgaon|gurugram|noida|kolkata|kochi|cochin|trivandrum",
    "thiruvananthapuram|new delhi|ahmedabad|coimbatore|jaipur|indore|haryana|karnataka|maharashtra|telangana|china|shanghai|beijing|shenzhen",
    "guangzhou|guangdong|chengdu|dalian|suzhou|wuhan|taiwan|taipei|korea|seoul|philippines|manila|makati|taguig",
    "quezon|cebu|vietnam|hanoi|ho chi minh|thailand|bangkok|pakistan|karachi|lahore|bangladesh|dhaka|sri lanka|colombo",
    "usa|united states|new york|chicago|boston|houston|dallas|atlanta|denver|seattle|los angeles|san francisco|san jose|philadelphia",
    "phoenix|charlotte|tampa|miami|detroit|minneapolis|cincinnati|jersey city|irving|jacksonville|mclean|washington|canada|toronto",
    "vancouver|montreal|calgary|mississauga|ottawa|quebec|ontario|mexico|ciudad de mexico|monterrey|guadalajara|brazil|brasil|sao paulo",
    "rio de janeiro|argentina|buenos aires|colombia|bogota|medellin|chile|santiago|peru|lima|ecuador|quito|costa rica|heredia",
    "panama|egypt|cairo|morocco|casablanca|tunis|tunisia|algeria|nigeria|lagos|kenya|nairobi|ghana|accra",
    "south africa|johannesburg|cape town|saudi|riyadh|jeddah|qatar|doha|kuwait|bahrain|manama|oman|muscat|amman",
    "lebanon|beirut|israel|tel aviv|turkey|turkiye|istanbul|ankara|izmir|romania|bucharest|bucuresti|bulgaria|sofia",
    "hungary|budapest|greece|athens|serbia|belgrade|croatia|zagreb|ukraine|kyiv|kazakhstan|almaty|azerbaijan|baku",
    "tbilisi|russia|moscow|slovakia|bratislava|slovenia|ljubljana|lithuania|vilnius|latvia|riga|estonia|tallinn|norway",
    "oslo|iceland|cyprus|nicosia|limassol|malta|mauritius|caba|cordoba argentina|msida|kingston|port of spain|trinidad|curacao",
    "nassau|bahamas|cayman|bermuda|barranquilla|guatemala|el salvador|san salvador|honduras|dominican|santo domingo|puerto rico|uruguay|montevideo",
    "paraguay|asuncion|bolivia|la paz|venezuela|caracas|alajuela|san antonio|santiago de chile|polanco|queretaro|tijuana|campinas|curitiba",
    "porto alegre|belo horizonte|recife|durban|pretoria|sandton|kampala|uganda|dar es salaam|tanzania|kigali|addis ababa|ethiopia|abidjan",
    "dakar|senegal|lusaka|zambia|harare|zimbabwe|luanda|angola|maputo|mozambique|gaborone|botswana|windhoek|namibia",
    "tashkent|uzbekistan|yerevan|armenia|minsk|belarus|skopje|sarajevo|bosnia|podgorica|tirana|albania|pristina|chisinau",
    "moldova|cluj|timisoara|iasi|thessaloniki|myanmar|yangon|cambodia|phnom penh|laos|vientiane|mongolia|nepal|kathmandu",
    "macau|fiji|papua|port moresby|haifa|iraq|baghdad|erbil|khobar|dammam|dhahran|mysore|mysuru|nagpur",
    "vadodara|lucknow|bhubaneswar|chandigarh|mohali|hangzhou|nanjing|tianjin|qingdao|xiamen|xian|chongqing|kaohsiung|hsinchu",
    "taichung|busan|incheon|davao|laguna|da nang|binh duong|dong nai|chonburi|rayong|samut prakan|nonthaburi|pathum thani|indianapolis",
    "salt lake city|pittsburgh|nashville|milwaukee|kansas city|st louis|saint louis|cleveland|baltimore|orlando|raleigh|sacramento|san diego|las vegas",
    "stamford|hartford|new jersey|north carolina|winnipeg|edmonton|saskatoon|us|georgia|jordan",
  ].join("|")})\\b`,
);
/** SuccessFactors ends an address in the state and postcode: "…-NJ-08807", "…-TN-600113". */
const US_OR_INDIAN_CODE = / (A[LKZRP]|C[AOT]|DE|FL|GA|GJ|HR|I[LNA]|K[SYAL]|LA|M[EDAINSOTHP]|N[EVHJMYCD]|O[HKR]|PA|RI|RJ|S[CD]|T[NXSG]|U[TP]|V[TA]|W[AVIB]|DL) \d{5,6}$/;

/** Words these employers use for people with years behind them, beside those the title rules already know. */
const PRACTISED = /\b(supervising associate|senior associate|experimente(es?|s)?|gerente|jefe|jefa|encargad[oa]|chef(fe)? de|berufserfahren\w*|teamleiter\w*|asociado senior)\b/;
export const askingForMore = (title: string): boolean => careerStage(title, null) === "senior" || (PRACTISED.test(normalise(title)) && !/\b(stage|stagiaire|alternan\w*|intern(ship)?|trainee|graduate|praktik\w*|werkstudent\w*)\b/i.test(title));

/** Shop, branch and shift work that shares a word such as "consultant" or "operations" with the work this app is about. */
const COUNTER_WORK =
  /\b((casual|field|part[- ]time|weekend) merchandisers?|retail( sales| engagement)?( &| and)?( service)? (consultants?|assistants?|advis[eo]rs?|associates?|executives?|key holders?)|(home |branch )?banking consultants?|personal bankers?|tellers?|beauty (consultants?|advis[eo]rs?)|desk consultants?|service desk|operations? (agents?|apprentices?)|plumbers?|electricians?|fitters?|welders?|medical officers?|casual)\b/i;
export const isCounterWork = (title: string): boolean => COUNTER_WORK.test(title);

/**
 * How soon a page is worth reading, from its address alone. Null: the address already shows that the app would not keep it.
 * 3 is a starter role in a country the app keeps, 0 an address that says little.
 */
export function worthReading(address: string): number | null {
  const words = wordsIn(address);
  if (!words) return 0;
  if (askingForMore(words) || isCounterWork(words) || familiesOf(words, "consulting").length === 0) {
    // A title in letters this app has no words for says nothing either way.
    return /[^\u0000-\u024f\s\d]{2}/.test(words) ? 0 : null;
  }
  const countries = countriesFromText(words);
  const kept = inKeptCountry(countries);
  if (!kept && (countries.length > 0 || ELSEWHERE.test(normalise(words)) || US_OR_INDIAN_CODE.test(words))) return null;
  return (careerStage(words, null) === "early" ? 2 : 0) + (kept ? 1 : 0);
}

/** Work with a name of its own, which a bare "associate" or "intern" beside it does not turn into the employer's main work. */
const NAMED_WORK = /\b(creative|design\w*|video|graphic\w*|media|communications?|events?|marketing|learning|training|talent|payroll|legal|law|secretar\w*|executive assistant|personal assistant|office (assistant|manager|coordinator)|IT|developers?|technology|digital|data entry|librar\w*|catering|concierge|graphics)\b/i;
const PROGRAMME = /\b(management|graduate|leadership|future leaders?|commercial|business)\b.*\b(trainees?|traineeship|program(me)?|scheme|associate)\b|^\W*(graduates?|trainees?|interns?|internships?|graduate (role|position|opportunit(y|ies)))\b[\W\d]*$/i;
/** What a bare title such as "Graduate Programme 2027" or "Associate" means at this kind of employer. Null when that is a guess. */
export function workBehind(title: string, sector: Sector | null): string | null {
  if (NAMED_WORK.test(title)) return null;
  if (sector === "consulting") return "Consulting";
  if (!PROGRAMME.test(title)) return null;
  return sector === "finance" ? "Finance" : sector === "consumer goods" ? "Commercial" : null;
}
