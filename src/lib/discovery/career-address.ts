import { countriesFromText } from "./countries";
import { careerStage, familiesOf, inKeptCountry } from "./select";
import type { Sector } from "./types";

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
    (url.hostname.endsWith(".myworkdayjobs.com") && /_([A-Za-z]*[-_]?\d[\w-]*)$/.exec(last)?.[1]) ||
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
    .trim();
}

/** Places outside the countries this app keeps, as addresses name them. Only used to save a request, never to describe a vacancy. */
const ELSEWHERE =
  /\b(india|bengaluru|bangalore|chennai|hyderabad|mumbai|pune|gurgaon|gurugram|noida|kolkata|kochi|cochin|trivandrum|thiruvananthapuram|new delhi|ahmedabad|coimbatore|jaipur|indore|haryana|karnataka|maharashtra|telangana|china|shanghai|beijing|shenzhen|guangzhou|guangdong|chengdu|dalian|suzhou|wuhan|taiwan|taipei|korea|seoul|philippines|manila|makati|taguig|quezon|cebu|vietnam|hanoi|ho chi minh|thailand|bangkok|pakistan|karachi|lahore|bangladesh|dhaka|sri lanka|colombo|usa|united states|us|new york|chicago|boston|houston|dallas|atlanta|denver|seattle|los angeles|san francisco|san jose|philadelphia|phoenix|charlotte|tampa|miami|detroit|minneapolis|cincinnati|jersey city|irving|jacksonville|mclean|washington|canada|toronto|vancouver|montreal|calgary|mississauga|ottawa|quebec|ontario|mexico|ciudad de mexico|monterrey|guadalajara|brazil|brasil|sao paulo|são paulo|rio de janeiro|argentina|buenos aires|colombia|bogota|bogotá|medellin|chile|santiago|peru|lima|ecuador|quito|costa rica|heredia|panama|egypt|cairo|morocco|casablanca|tunis|tunisia|algeria|nigeria|lagos|kenya|nairobi|ghana|accra|south africa|johannesburg|cape town|saudi|riyadh|jeddah|qatar|doha|kuwait|bahrain|manama|oman|muscat|jordan|amman|lebanon|beirut|israel|tel aviv|turkey|türkiye|istanbul|ankara|izmir|romania|bucharest|bucuresti|bulgaria|sofia|hungary|budapest|greece|athens|serbia|belgrade|croatia|zagreb|ukraine|kyiv|kazakhstan|almaty|azerbaijan|baku|georgia|tbilisi|russia|moscow|slovakia|bratislava|slovenia|ljubljana|lithuania|vilnius|latvia|riga|estonia|tallinn|norway|oslo|iceland|cyprus|nicosia|limassol|malta|mauritius)\b/i;
/** SuccessFactors ends an address in the state and postcode: "…-NJ-08807", "…-TN-600113". */
const US_OR_INDIAN_CODE = / (A[LKZRP]|C[AOT]|DE|FL|GA|GJ|HR|I[LNA]|K[SYAL]|LA|M[EDAINSOTHP]|N[EVHJMYCD]|O[HKR]|PA|RI|RJ|S[CD]|T[NXSG]|U[TP]|V[TA]|W[AVIB]|DL) \d{5,6}$/;

/**
 * How soon a page is worth reading, from its address alone. Null: the address already shows that the app would not keep it.
 * 3 is a starter role in a country the app keeps, 0 an address that says little.
 */
export function worthReading(address: string): number | null {
  const words = wordsIn(address);
  if (!words) return 0;
  if (careerStage(words, null) === "senior" || familiesOf(words, "consulting").length === 0) {
    // A title in letters this app has no words for says nothing either way.
    return /[^\u0000-\u024f\s\d]{2}/.test(words) ? 0 : null;
  }
  const countries = countriesFromText(words);
  const kept = inKeptCountry(countries);
  if (!kept && (countries.length > 0 || ELSEWHERE.test(words) || US_OR_INDIAN_CODE.test(words))) return null;
  return (careerStage(words, null) === "early" ? 2 : 0) + (kept ? 1 : 0);
}

const PROGRAMME = /\b(management|graduate|leadership|future leaders?|commercial|business)\b.*\b(trainees?|traineeship|program(me)?|scheme|associate)\b|^\W*(graduates?|trainees?|interns?|internships?|graduate (role|position|opportunit(y|ies)))\b[\W\d]*$/i;
/** What a bare title such as "Graduate Programme 2027" or "Associate" means at this kind of employer. Null when that is a guess. */
export function workBehind(title: string, sector: Sector | null): string | null {
  if (sector === "consulting") return "Consulting";
  if (!PROGRAMME.test(title)) return null;
  return sector === "finance" ? "Finance" : sector === "consumer goods" ? "Commercial" : null;
}
