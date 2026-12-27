import type { JobRequirements } from "@/lib/domain/fit";
import { MARKETS } from "@/lib/domain/mobility";

/* Which vacancies are worth keeping: the kind of work, how senior it is, and where it is. Nothing here looks at a person. */

export const FAMILIES = ["consulting", "strategy", "business analysis", "operations", "commercial", "finance", "data"] as const;
export type Family = (typeof FAMILIES)[number];

const FAMILY_WORDS: Record<Family, RegExp> = {
  consulting: /\bconsult(ants?|ing|ancy|ancies|ora?|orias?|ores)\b|\badvisory\b|\bconseil\b|\bberat(er|erin|ung)\b|\bkonsult\w*|\bconsulente\b/i,
  strategy: /\bstrateg\w*|\bstratég\w*|\bchief of staff\b|\bfounder[’']?s[’']? (associate|office)\b|\bspecial projects\b|\bcorporate development\b|\btransformation\b|\bmarket (intelligence|research|insights?)\b|\binsights?\b|\b(research|industry|policy) (analyst|associate)\b/i,
  "business analysis": /\bbusiness (process )?anal\w+|\banalysts?\b|\banalista?\b|\banalyste\b|\bbusiness (intelligence|planning|management)\b/i,
  operations: /\bop(eration|érations?|eraciones|erasional)\w*|\bsupply chain\b|\blogisti\w*|\bprocurement\b|\bsourcing\b|\bproject (coordinator|support|officer|management)\b|\bprogramme? (officer|coordinator|support|associate)\b|\bPMO\b|\bimplementation\b|\bonboarding\b|\brisk\b|\bcompliance\b/i,
  commercial: /\bcommercial\w*|\bsales\b|\bbusiness develop\w*|\baccount (executives?|management|associate|development)\b|\bpartnerships?\b|\bpricing\b|\brevenue\b|\bcategory\b|\bmerchandis\w*|\b(brand|trade|product|growth) marketing\b|\bgo[- ]to[- ]market\b|\bclient (services?|solutions?)\b|\bcustomer success\b|\bvertrieb\w*/i,
  finance: /\bfinan[czs]\w*|\baccount(ants?|ing|s (payable|receivable))\b|\baudit\w*|\btax\b|\btreasury\b|\bFP&A\b|\bcredit\b|\binvest(ment|ments|or relations)\b|\bvaluations?\b|\bcontrolling\b|\bunderwrit\w*|\bM&A\b|\bfund\b|\bcomptab\w*|\bcontr[oô]le de gestion\b|\bbuchhalt\w*|\bakuntan\w*/i,
  data: /\bdata (analy\w*|scien\w*|strateg\w*|governance|associate|consult\w*|insights?|intern\w*|steward)\b|\banalytics\b|\bstatisti\w*/i,
};

/** Work outside the seven families, whatever else the title says. */
const OTHER_WORK =
  /\b(engineer(s|ing)?|ingénieur\w*|ingenieur\w*|developer|entwickler\w*|programmer|devops|architect|technician\w*|technical support|nurs\w+|physician|doctor|therapist|pharmacist|clinical|driver|fleet|crew|daily worker|support staff|(machine|forklift|plant) operator|warehouse|picker|packer|cook|chef|barista|banquet\w*|housekeep\w*|locker room|receptionist|teacher|tutor|lecturer|lawyer|counsel|attorney|(?<!tax (?:&|and) )legal|juriste|paralegal|recruit(er|ing|ment)|talent acquisition|HR|human resources|people operations|designer|artist|videographer|copywriter|traders?|trading intern|quant|quantitative (researcher|trader|developer)|phd|store|shop|retail assistant|sales (assistant|advisor|promot\w+)|field (auditor|investigator)|survey(or|ing)|ornitholog\w+|ecolog\w+|lab analyst|customer (service|support|care)|call cent(er|re)|contact cent(er|re)|electrician|mechanic|maintenance|facilit(y|ies)|cleaner|courier|travel consultant|beauty|wellness|interpreter|translator|moderator|content creat\w+|social media)\b/i;
/** "SAP consultant" and "SOC analyst" are technology jobs under a business name. */
const TECHNICAL =
  /\b(sap|java|\.net|openshift|cloud|network|firmware|linux|oracle|workday|successfactors|servicenow|cyber\w*|security|soc|qc|laboratory|incident response|threat|vulnerability|safety|environmental|acoustic\w*|structural|geotechnical|electrical|mechanical|electronics?|nuclear|nucléaire|software|machine learning|ML|infrastructure|it support|desktop|BMS|biolog\w*|chemi\w*)\b/i;

/** The kinds of work a title names. A bare "Graduate Programme" or "Associate" is read through its department. */
export function familiesOf(title: string, department: string | null = null): Family[] {
  if (OTHER_WORK.test(title) || TECHNICAL.test(title)) return [];
  const named = (text: string) => FAMILIES.filter((f) => FAMILY_WORDS[f].test(text));
  const found = named(title);
  // "Data Analyst" is data, not also business analysis.
  if (found.length > 1 && /^\W*(\w+[ -])?(data|financial|credit|risk) analyst/i.test(title)) return found.filter((f) => f !== "business analysis");
  if (found.length || !department || !/\b(graduates?|trainee|associates?|intern(ship)?s?|officer|specialist|executive|assistant|programme|program|stage|praktikum|praktikant\w*|werkstudent\w*|working student)\b/i.test(title)) return found;
  return OTHER_WORK.test(department) || TECHNICAL.test(department) ? [] : named(department);
}

const INTERN = String.raw`\b(intern|interns|internship|internships|trainee|traineeship|working student|student assistant|werkstudent\w*|praktik(um|ant\w*)|pflichtpraktikum|stage|stagiaire|alternan(ce|t|te)|apprenti(ce|ceship)?|becari[oa]|prácticas|tirocinio|magang|graduate (programme?|scheme|analyst|consultant|associate|trainee)|summer analyst|placement)\b`;
const EARLY = new RegExp(INTERN + String.raw`|\b(graduates?|entry[- ]level|junior|jr|new grad|campus|analysts?|analystes?|associates?|assistant|coordinator|administrator|school leaver)\b`, "i");
/** "SR&T" is Strategy, Risk and Transactions, a line of work and not a level. */
const SENIOR =
  /\b(senior|medior|intermediate|managerial|M\/SM|MA\/SM|SM\/M|managing consultant|staff data|founding|sr(?!&)|snr|sénior|mid[- ]senior|managers?|manajer|director|directeur|directrice|direktur|head|principal|lead|leader|leiter\w*|vp|svp|evp|avp|vice president|president|partner|chief(?! of staff)|c[efot]o|expert|experienced|erfaren|confirmée?|responsable|supervisor|spv|III|IV|MBA)\b/i;
/** Selling to the largest customers, which goes to people with years of selling behind them. */
const BIG_ACCOUNTS = /(?=.*\b(account executive|sales)\b)(?=.*\b(enterprise|strategic|platforms?|large|named accounts)\b)/i;
/** The word intern or graduate describes who is managed or hired, not the job. */
const ABOUT_INTERNS = /\b(intern(ship)?s?|graduates?|trainees?|placement|student|campus)\b( \w+)? (managers?|recruit\w*|lead|coordinator|director|head)\b|\b(managers?|head|director|lead),? (of |for )?(\w+ )?(internships?|graduates?|trainees?|campus)\b/i;

export type CareerStage = "early" | "unclear" | "senior";

/**
 * Early: internships, graduate roles, analysts and associates, and anything asking for 0 to 3 years.
 * Senior: the title says so, or 4 or more years are required. Neither: unclear, and the person is told.
 */
export function careerStage(title: string, minYears: number | null): CareerStage {
  const starter = new RegExp(INTERN, "i").test(title) && !ABOUT_INTERNS.test(title);
  if (minYears !== null && minYears >= 4) return "senior";
  if ((SENIOR.test(title) || BIG_ACCOUNTS.test(title)) && !starter) return "senior";
  if (EARLY.test(title) || minYears !== null) return "early";
  return "unclear";
}

/** The years that count for the stage. A wish for five years or more is no entry-level wish either. */
export function yearsAsked(requirements: Pick<JobRequirements, "minYears"> | null): number | null {
  const need = requirements?.minYears;
  return need && (need.years >= 5 || !need.text.endsWith("(preferred)")) ? need.years : null;
}

/** North America is left out: its boards are by far the largest and few people here can apply. */
const KEPT = new Set(Object.keys(MARKETS).filter((c) => c !== "US" && c !== "CA"));
export const inKeptCountry = (countries: string[]): boolean => countries.some((c) => KEPT.has(c));

/** Pages that collect names for later, and invitations to events, are not vacancies. */
const NOT_A_VACANCY =
  /\b(talent (pool|community|network)|register your interest|expression of interest|general (application|interest)|open application|speculative|spontan\w*|initiativbewerbung|future opportunities|workshop|open days?|webinar|networking event|insight (days?|evenings?)|master class|lunch|meets|boost your|consulting days?|deine bewerbung)\b/i;

export type Candidate = { title: string; department: string | null; countries: string[] };
/** What can be told before the description is read, so that no request is spent on the rest. */
export const looksRelevant = (c: Candidate): boolean =>
  !NOT_A_VACANCY.test(c.title) && inKeptCountry(c.countries) && careerStage(c.title, null) !== "senior" && familiesOf(c.title, c.department).length > 0;
