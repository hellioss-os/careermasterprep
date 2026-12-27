import { graduateRoute } from "@/content/mobility";
import type { FactInput } from "@/lib/ai/types";
import type { RecommendationGroup, TextKind } from "@/lib/domain/discovery";
import type { Evidence, Sponsorship } from "@/lib/domain/mobility";
import type { Language, WorkAuthorization } from "@/lib/domain/profile";
import { degreesIn, languageName } from "@/lib/jobs/requirements";
import { SKILLS } from "@/lib/jobs/skills";
import { normalise, windowAround } from "@/lib/jobs/text";
import { countriesFromText, countryLabel, declaredCode, inCountry } from "./countries";
import { graduationWindow } from "./graduation";
import { careerStage, familiesOf, yearsAsked, type Family } from "./select";
import { COVERED_LANGUAGES } from "./rights";
import { ALSO_ASKS_RIGHTS, rightsEvidence, UNREAD } from "./sponsorship";
import type { Sector, StoredRequirements } from "./types";

/* Puts one vacancy in a group for one person, with the reasons, using only what the person declared or confirmed. */

export type Seeker = {
  targetRoles: string[];
  targetIndustries: string[];
  targetLocations: string[];
  /** ISO codes. */
  targetCountries: string[];
  nationality: string | null;
  workAuthorizations: WorkAuthorization[];
  languages: Language[];
  graduationMonth: string | null;
  experienceYears: number | null;
  facts: Pick<FactInput, "kind" | "title" | "organization" | "detail">[];
};
export type RankedPosting = {
  title: string;
  department: string | null;
  countries: string[];
  sector: Sector | null;
  sponsorship: Sponsorship;
  requirements: Omit<StoredRequirements, "skills"> | null;
  /** Names of the skills the vacancy asks for, from the list the app knows. */
  skills: string[];
  /** "snippet": only a few words of a search index are known, and they never rule a vacancy out. */
  textKind?: TextKind;
};
export type Ranking = { group: RecommendationGroup; sponsorship: Sponsorship; reasons: string[]; relevance: number | null; relevanceReasons: string[] };

const both = new Intl.ListFormat("en-GB", { type: "conjunction" });
const either = new Intl.ListFormat("en-GB", { type: "disjunction" });
const places = (codes: string[], style = either) => style.format(codes.map(inCountry));
const quoted = (text: string) => `“${windowAround(text, 0, 260)}”`;
const required = (r: { text: string } | null | undefined) => !!r && !r.text.endsWith("(preferred)");
const month = (m: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${m}-01T00:00:00Z`));

/** Countries where a confirmed fact names a degree. The organisation has to say the country or a city in it, and only one. */
export function degreeCountries(facts: Seeker["facts"]): string[] {
  return [
    ...new Set(
      facts.flatMap((f) => {
        if (f.kind !== "education" || !degreesIn(f.title).some((d) => d === "bachelor" || d === "master" || d === "doctorate")) return [];
        const at = countriesFromText(`${f.organization}; ${f.title}`);
        return at.length === 1 ? at : [];
      }),
    ),
  ];
}

/** Said wherever the few words of a search index are all there is. */
export const EXCERPT_NOTE = "Only a short excerpt from a search index is known. Open the vacancy and read all of it before you decide.";
/** Entry-level posts often ask for a year or two, and count internships. More than that rules a person out. */
const YEARS_WITHIN_REACH = 2;

/** Silence can only be stated about a text the rules can read. */
function silence(language: string | null | undefined): string {
  if (language === null) return "The app could not tell what language the vacancy is in, so read it for anything about sponsorship.";
  if (language && !COVERED_LANGUAGES.includes(language)) return `The vacancy is written in ${language}, which the app cannot check for sponsorship. Read it or ask the employer.`;
  return "The vacancy does not say whether it sponsors. Ask the employer.";
}

type Prepared = {
  /** What they declared, by country. */
  declared: Map<string, WorkAuthorization["status"]>;
  degrees: string[];
  roles: { name: string; stems: string[]; families: Family[] }[];
  countries: string[];
  spoken: Set<string>;
  skills: Set<string>;
};
const prepared = new WeakMap<Seeker, Prepared>();
/** What only depends on the person, worked out once for thousands of vacancies. */
function prepare(person: Seeker): Prepared {
  const known = prepared.get(person);
  if (known) return known;
  const made: Prepared = {
    declared: new Map(
      person.workAuthorizations.flatMap((w) => {
        const code = declaredCode(w.country);
        return code ? [[code, w.status] as const] : [];
      }),
    ),
    degrees: degreeCountries(person.facts),
    roles: person.targetRoles.map((name) => ({ name, stems: stems(name), families: familiesOf(name) })),
    countries: person.targetCountries.length ? person.targetCountries : [...new Set(person.targetLocations.flatMap((l) => declaredCode(l) ?? []))],
    spoken: new Set(person.languages.map((l) => languageName(l.name))),
    skills: new Set(SKILLS.filter((s) => person.facts.some((f) => (s.shown ?? s.asked).test(`${f.title}. ${f.detail}`))).map((s) => s.name)),
  };
  prepared.set(person, made);
  return made;
}

type TitleFacts = { stems: Set<string>; byTitle: Family[]; early: boolean };
const titles = new Map<string, TitleFacts>();
/** The same titles come back with every request, and reading one takes many patterns. */
function readTitle(title: string): TitleFacts {
  let facts = titles.get(title);
  if (!facts) {
    if (titles.size >= 20_000) titles.clear();
    facts = { stems: new Set(stems(title)), byTitle: familiesOf(title), early: careerStage(title, null) === "early" };
    titles.set(title, facts);
  }
  return facts;
}

/** Years asked for beyond what they have. */
export const yearsShort = (p: Pick<RankedPosting, "requirements">, person: Seeker): number => {
  const years = p.requirements?.minYears;
  return years && required(years) && person.experienceYears !== null ? Math.max(0, years.years - person.experienceYears) : 0;
};
export const outOfReach = (p: Pick<RankedPosting, "requirements">, person: Seeker) => yearsShort(p, person) > YEARS_WITHIN_REACH;

export function placeInGroup(p: RankedPosting, person: Seeker): Pick<Ranking, "group" | "sponsorship" | "reasons"> {
  const { countries } = p;
  const { declared, degrees } = prepare(person);
  const excerptOnly = p.textKind === "snippet";
  /** Null when they have not said. */
  const may = (c: string) => (declared.has(c) ? declared.get(c) !== "needs_sponsorship" : null);
  const open = countries.length > 0 && countries.every((c) => may(c));
  const lacking = countries.length > 0 && countries.every((c) => may(c) === false);
  const undeclared = countries.filter((c) => may(c) === null);
  let sponsorship = p.sponsorship;
  const rights = rightsEvidence(sponsorship);
  const rule = rights?.rule;
  const asked = rights ? quoted(rights.evidence.excerpt) : "";
  const words = sponsorship.evidence[0]?.excerpt ?? "";

  const no: string[] = [];
  const years = p.requirements?.minYears;
  const short = yearsShort(p, person);
  const asks = short > 0 ? `It asks for ${years!.years} ${years!.years === 1 ? "year" : "years"} of experience and you gave ${person.experienceYears}.` : "";
  if (short > YEARS_WITHIN_REACH) no.push(`${asks} The vacancy says: ${quoted(years!.quote)}`);
  const window = graduationWindow(p.requirements);
  const outside = window && person.graduationMonth && ((window.from && person.graduationMonth < window.from) || (window.to && person.graduationMonth > window.to));
  if (outside) {
    no.push(`Your graduation in ${month(person.graduationMonth!)} is outside the stated window. The vacancy says: ${quoted(window.quote)}`);
  }
  if (rule === "citizens" || rule === "citizens_or_pr") {
    const who = rule === "citizens" ? "citizens" : "citizens or permanent residents";
    const member = countries.some((c) => declared.get(c) === "citizen_or_pr");
    const known = countries.length > 0 && countries.every((c) => declared.has(c));
    const otherCitizen = rule === "citizens" && person.nationality !== null && countries.length > 0 && !countries.includes(person.nationality);
    if (!member && (known || otherCitizen)) no.push(`It is only for ${who}, and you have not declared that you are one. The vacancy says: ${asked}`);
  }

  // A graduate visa gives a right to work of its own, so it can matter where a right to work is asked for.
  const route = (rule && rule !== "right_to_work") || sponsorship.status === "none" || sponsorship.status === "explicit" ? undefined : degrees.find((c) => countries.includes(c) && !may(c) && graduateRoute(c));
  const page = route && graduateRoute(route);
  if (route && page) {
    const evidence: Evidence = { claim: `${page.title} may apply to people with a degree from ${inCountry(route)}. ${page.description}`.slice(0, 300), excerpt: "", sourceName: page.publisher, sourceUrl: page.url, sourceDate: null, checkedOn: page.readOn, jurisdiction: route };
    sponsorship = { status: "graduate_route", evidence: [evidence, ...sponsorship.evidence].slice(0, 8) };
  }
  if (lacking && p.sponsorship.status === "none") no.push(`It does not sponsor, and you declared that you need sponsorship in ${places(countries, both)}. The vacancy says: ${quoted(words)}`);
  if (lacking && rule === "right_to_work" && !route) no.push(`It asks for an existing right to work, and you declared that you need sponsorship in ${places(countries, both)}. The vacancy says: ${quoted(words)}`);
  if (lacking && rule === "clearance") no.push(`It asks for security clearance or years of residence, and you declared that you need sponsorship in ${places(countries, both)}. The vacancy says: ${asked}`);
  if (no.length && !excerptOnly) return { group: "excluded", sponsorship, reasons: no };

  const notes: string[] = excerptOnly ? [EXCERPT_NOTE, ...no] : [];
  if (short > 0 && !(excerptOnly && short > YEARS_WITHIN_REACH)) notes.push(`${asks} Internships may count, so read its exact words: ${quoted(years!.quote)}`);
  if (careerStage(p.title, yearsAsked(p.requirements)) === "unclear") notes.push("Neither the title nor the text says how senior it is. Check before you apply.");
  if (window && !person.graduationMonth) notes.push(`It gives a graduation window, and your profile has no graduation month. The vacancy says: ${quoted(window.quote)}`);

  if (open) {
    const reasons = [`You declared that you may work in ${places(countries, both)}.`];
    if (rule === "citizens") reasons.push(`It is only for citizens, so check that you are one. The vacancy says: ${asked}`);
    if (rule === "clearance") reasons.push(`It asks for security clearance or years of residence. The vacancy says: ${asked}`);
    const unread = sponsorship.evidence.find((e) => e.claim === UNREAD);
    if (unread) reasons.push(`${unread.claim} It says: ${quoted(unread.excerpt)}`);
    return { group: "open_to_you", sponsorship, reasons: [...reasons, ...notes] };
  }
  if (sponsorship.status === "explicit") {
    const also = sponsorship.evidence.find((e) => e.claim === ALSO_ASKS_RIGHTS);
    return { group: "sponsored", sponsorship, reasons: [`The vacancy says: ${quoted(words)}`, ...(also ? [`${also.claim} It says: ${quoted(also.excerpt)}`] : []), ...notes] };
  }

  const reasons: string[] = [];
  if (!countries.length) reasons.push("The vacancy does not name a country the app recognises.");
  if (route && page) reasons.push(`You have a degree from ${inCountry(route)}, so ${page.title} may cover this role. It depends on where and when you graduate and on the rules of the day.`);
  else if (sponsorship.status === "possible") reasons.push(sponsorship.evidence.at(-1)!.claim);
  else if (sponsorship.status === "none") reasons.push(`It does not sponsor. The vacancy says: ${quoted(words)}`);
  else if (sponsorship.status === "authorization_required") reasons.push(`${sponsorship.evidence[0]!.claim} The vacancy says: ${quoted(words)}`);
  else if (excerptOnly) reasons.push(...sponsorship.evidence.filter((e) => e.excerpt).map((e) => `${e.claim} It says: ${quoted(e.excerpt)}`));
  else if (words) reasons.push(`${sponsorship.evidence[0]!.claim} It says: ${quoted(words)}`);
  else reasons.push(silence(p.requirements?.writtenIn));
  // The register speaks for the employer and not for a line in the vacancy, so both are shown.
  if ((route && page) || sponsorship.status === "possible") {
    const line = sponsorship.evidence.find((e) => e.claim === UNREAD);
    if (line) reasons.push(`${line.claim} It says: ${quoted(line.excerpt)}`);
  }
  if (undeclared.length) reasons.push(`You have not said whether you may work in ${places(undeclared)}. Add it to your profile.`);
  return { group: "unverified", sponsorship, reasons: [...reasons, ...notes] };
}

const LEVEL_WORDS = new Set("junior senior intern internship graduate trainee entry level associate assistant staff role programme program officer executive and or of in the".split(" "));
const stems = (s: string) => normalise(s).split(" ").filter((w) => w && !LEVEL_WORDS.has(w)).map((w) => w.slice(0, 6));

const SECTOR_WORDS: Record<Sector, RegExp> = {
  consulting: /consult|advisory|konsult/i,
  technology: /\b(tech|technology|software|saas|e-?commerce|digital|internet|start-?ups?|ai)\b|teknologi/i,
  finance: /financ|bank|fintech|insurance|invest|keuangan/i,
  "consumer goods": /fmcg|cpg|consumer/i,
  marketing: /marketing|advertis|media|communications?/i,
  logistics: /logistic|supply chain|transport|shipping/i,
  energy: /energy|\boil\b|\bgas\b|renewable|solar|mining/i,
  engineering: /engineering|construction|infrastructure/i,
  health: /health|pharma|medical|life sciences?|hospital/i,
  research: /research|insight|intelligence/i,
  public: /public|government|non-?profit|ngo|development|policy|international organi/i,
};

/** With `brief` only the number is worked out. Sentences for thousands of vacancies that nobody sees take longer than the rest. */
const KNOWN_FROM_EXCERPT = 0.8;

export function relevanceOf(p: RankedPosting, person: Seeker, brief = false): Pick<Ranking, "relevance" | "relevanceReasons"> {
  const { roles, countries: wantedCountries, spoken, skills } = prepare(person);
  if (!person.targetRoles.length && !person.targetIndustries.length && !wantedCountries.length) {
    return { relevance: null, relevanceReasons: ["Set target roles, industries or countries in your profile to see how close this is."] };
  }
  const parts: [score: number, weight: number][] = [];
  const reasons: string[] = [];
  const say = (sentence: () => string) => {
    if (!brief) reasons.push(sentence());
  };
  const about = readTitle(p.title);
  const families = about.byTitle.length ? about.byTitle : familiesOf(p.title, p.department);

  if (person.targetRoles.length) {
    const title = about.stems;
    const named = roles.find((r) => r.stems.length > 0 && r.stems.every((w) => title.has(w)))?.name;
    // "Analyst" alone says little. "Strategy" in "Strategy analyst" is what the person is after.
    const close = roles.find((r) => r.stems.some((w) => w !== "analys" && title.has(w)))?.name;
    const alike = roles.find((r) => r.families.some((f) => families.includes(f)))?.name;
    const byTitle = about.byTitle.length > 0;
    const match = named ? 100 : close ? 85 : alike ? (byTitle ? 55 : 40) : 0;
    // For someone starting out, a title that shows it is a first job is worth more than one that does not say.
    const starting = person.experienceYears !== null && person.experienceYears <= 2;
    const { early } = about;
    parts.push([starting && !early ? match * 0.8 : match, 45]);
    if (named) say(() => `The title names your target role ${named}.`);
    else if (close) say(() => `The title is close to your target role ${close}.`);
    else if (alike) say(() => `It is the same kind of work as your target role ${alike}.`);
    else say(() => "The title does not match your target roles.");
    if (match && starting) say(() => early ? "The title fits someone early in their career." : "The title does not say how senior it is, which lowers the score.");
  }
  if (wantedCountries.length) {
    const hits = p.countries.filter((c) => wantedCountries.includes(c));
    parts.push([hits.length ? 100 : 0, 20]);
    say(() => hits.length ? `${both.format(hits.map(countryLabel))} ${hits.length > 1 ? "are among" : "is one of"} your target countries.` : "It is outside your target countries.");
  }
  if (person.targetIndustries.length && p.sector) {
    const hit = person.targetIndustries.find((i) => SECTOR_WORDS[p.sector!].test(i));
    parts.push([hit ? 100 : 0, 10]);
    if (hit) say(() => `The employer works in your target industry ${hit}.`);
  }
  const names = p.skills.length && person.facts.length ? new Set(p.skills.map((name) => name.replace(" (preferred)", ""))) : null;
  const asked = names ? SKILLS.filter((s) => names.has(s.name)) : [];
  if (asked.length) {
    const shown = asked.filter((s) => skills.has(s.name));
    parts.push([Math.round((100 * shown.length) / asked.length), 15]);
    say(() => shown.length ? `Your confirmed facts show ${shown.length} of the ${asked.length} skills it asks for: ${both.format(shown.slice(0, 5).map((s) => s.name))}${shown.length > 5 ? " and more" : ""}.` : `Your confirmed facts show none of the ${asked.length} skills it asks for.`);
  }
  const inText = (p.requirements?.languages ?? []).filter((l) => required(l));
  // "Analyst (Thai Speaker)" often says so nowhere else.
  const inTitle = !/speak/i.test(p.title) ? [] : [...p.title.matchAll(/(\p{L}+)[- ]speak(?:er|ers|ing)\b/giu)].map((m) => languageName(m[1]!)).filter((name) => !spoken.has(name) && !inText.some((l) => l.language.split(" or ").includes(name)));
  const languages = [...inText, ...inTitle.map((language) => ({ language, text: `${language} in the title` }))];
  if (languages.length && person.languages.length) {
    const missing = languages.filter((l) => !l.language.split(" or ").some((name) => spoken.has(name)));
    // Half of the languages is not half of the job.
    parts.push([missing.length ? 0 : 100, inTitle.length ? 40 : 20]);
    for (const l of missing) say(() => l.text.startsWith("Written in") ? `The vacancy is written in ${l.language}, which you have not listed.` : `It asks for ${l.language}, which you have not listed.`);
  }
  const weight = parts.reduce((n, [, w]) => n + w, 0);
  // A title and a place are not the whole job, so no such role may look like a perfect match.
  const known = p.textKind === "snippet" ? KNOWN_FROM_EXCERPT : 1;
  if (known < 1) say(() => "Only an excerpt is known, not what the job asks for, which lowers the score.");
  return { relevance: weight ? Math.round((known * parts.reduce((n, [s, w]) => n + s * w, 0)) / weight) : null, relevanceReasons: reasons };
}

export function rankPosting(p: RankedPosting, person: Seeker): Ranking {
  return { ...placeInGroup(p, person), ...relevanceOf(p, person) };
}

/** Stated sponsorship is the rarest and matters most, so it comes first. */
export const GROUP_ORDER: RecommendationGroup[] = ["sponsored", "open_to_you", "unverified", "excluded"];
