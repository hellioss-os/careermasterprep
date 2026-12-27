import type { Platform, SearchOnlyPlatform } from "@/lib/domain/discovery";
import { normalise } from "@/lib/jobs/text";
import { countryLabel } from "./countries";

/*
 * Which searches to make today. The index allows a few each day, so the plan goes through every kind of work, country
 * and platform in turn, and spends a third of the day on what the people here look for.
 */

export const KINDS = ["management consulting", "strategy consulting", "corporate strategy", "business analyst", "commercial strategy", "graduate programmes"] as const;
export type Kind = (typeof KINDS)[number];

export type Within = "month" | "quarter";

/** "company" stands for employers' own sites, wherever they are. */
export type SearchTarget = SearchOnlyPlatform | "company";
export type PlannedQuery = {
  query: string;
  target: SearchTarget;
  kind: Kind;
  country: string;
  /** Boards take vacancies down after weeks, and an index keeps them for years. */
  within: Within;
};

/** Few words, because an index finds little for long ones on a single site. They take turns by the week. */
const ENGLISH: Record<Kind, string[]> = {
  "management consulting": ["management consulting graduate", "junior consultant"],
  "strategy consulting": ["strategy consulting graduate", "strategy associate consultant"],
  "corporate strategy": ["corporate strategy analyst", "strategy intern"],
  "business analyst": ["business analyst graduate", "junior business analyst"],
  "commercial strategy": ["commercial analyst graduate", "pricing analyst graduate"],
  "graduate programmes": ["graduate programme", "management associate programme"],
};
/** Job posts in Indonesia mix both languages, so the words do as well. */
const INDONESIAN: Record<Kind, string[]> = {
  "management consulting": ["junior consultant", "konsultan manajemen"],
  "strategy consulting": ["strategy consultant", "strategy analyst"],
  "corporate strategy": ["corporate strategy", "perencanaan strategis"],
  "business analyst": ["business analyst", "analis bisnis"],
  "commercial strategy": ["business development analyst", "commercial analyst"],
  "graduate programmes": ["management trainee program", "program lulusan baru fresh graduate"],
};
const CITY: Record<string, string> = { ID: "Jakarta", SG: "Singapore", GB: "London", AU: "Sydney", MY: "Kuala Lumpur", IE: "Dublin", DE: "Berlin", NL: "Amsterdam", FR: "Paris", ES: "Madrid", BE: "Brussels", SE: "Stockholm" };

/** Where each board keeps the vacancies of a country. A board that is not there has no entry. */
const SITES: Record<SearchOnlyPlatform, (country: string) => string | null> = {
  linkedin: (c) => (c === "US" ? "linkedin.com/jobs/view" : `${c === "GB" ? "uk" : c.toLowerCase()}.linkedin.com/jobs/view`),
  indeed: (c) => `${c === "GB" ? "uk" : c.toLowerCase()}.indeed.com/viewjob`,
  glassdoor: (c) => (CITY[c] ? "glassdoor.com/job-listing" : null),
  glints: (c) => ({ ID: "glints.com/id/opportunities/jobs", SG: "glints.com/sg/opportunities/jobs" })[c] ?? null,
  jobstreet: (c) => ({ ID: "id.jobstreet.com/job", SG: "sg.jobstreet.com/job", MY: "my.jobstreet.com/job" })[c] ?? null,
};
const WORKDAY = "myworkdayjobs.com";
/** Boards and collections of other people's vacancies. What the plan wants beyond the five boards is the employer itself. */
const NOT_EMPLOYERS = ["linkedin.com", "indeed.com", "glassdoor.com", "glints.com", "jobstreet.com", "mycareersfuture.gov.sg", "facebook.com", "brightnetwork.co.uk"];

/** The year in which someone who applies now would start. */
export const intakeYear = (now: Date) => now.getUTCFullYear() + (now.getUTCMonth() >= 6 ? 1 : 0);

function planned(target: SearchTarget, kind: Kind, country: string, year: number, turn = 0): PlannedQuery | null {
  const variants = country === "ID" && target !== "company" ? INDONESIAN[kind] : ENGLISH[kind];
  const words = `${variants[turn % variants.length]}${kind === "graduate programmes" && (country !== "ID" || target === "company") ? ` ${year}` : ""}`;
  // Workday serves the sites of thousands of employers, and its pages may be read.
  if (target === "company") return { target, kind, country, within: "month", query: `site:${WORKDAY} ${words} ${countryLabel(country)}` };
  const site = SITES[target](country);
  if (!site) return null;
  const city = CITY[country] ?? countryLabel(country);
  // Only with these words does the title of a Glassdoor page name the employer and the place.
  if (target === "glassdoor") return { target, kind, country, within: "quarter", query: `site:${site} "hiring" ${words} "Job in ${city}"` };
  return { target, kind, country, within: target === "glints" || target === "indeed" ? "quarter" : "month", query: `site:${site} ${words}${target === "glints" || target === "jobstreet" ? "" : ` ${city}`}` };
}

const EUROPE = ["DE", "NL", "IE", "FR", "ES", "BE", "SE"];
const WEEK = 7;

/** Every search worth making in a week, the most fruitful platforms with the most of them. */
export function weekOfQueries(week: number, year: number): PlannedQuery[] {
  const turn = (list: string[], i: number) => list[(week + i) % list.length]!;
  const wanted: [SearchTarget, Kind, string][] = KINDS.flatMap((kind, i): [SearchTarget, Kind, string][] => [
    ...["ID", "SG", "GB", "AU"].map((c): [SearchTarget, Kind, string] => ["linkedin", kind, c]),
    ["linkedin", kind, turn(EUROPE, i)],
    ["glints", kind, "ID"],
    ["jobstreet", kind, "SG"],
    ["company", kind, turn(["ID", "SG", "GB", "AU", turn(EUROPE, i)], i)],
    // These three seldom name the employer or the place, or show few single vacancies, so they get one search for each kind between them.
    [(["glassdoor", "indeed", "jobstreet"] as const)[(week + i) % 3]!, kind, ["GB", "SG", "ID"][(week + i) % 3]!],
  ]);
  return wanted.flatMap(([target, kind, country]) => planned(target, kind, country, year, week) ?? []);
}

/** How many people look for each kind of work and in each country. Counts only, because the searches leave the app. */
export type Interests = { kinds: Partial<Record<Kind, number>>; countries: Record<string, number> };

const KIND_WORDS: [Kind, RegExp][] = [
  ["strategy consulting", /strateg\w* consult|consult\w* strateg|strategy (associate|analyst) consult/],
  ["management consulting", /consult|konsult|advisory/],
  ["graduate programmes", /graduate|trainee|management associate|programme?\b|lulusan/],
  ["corporate strategy", /strateg|planning|perencanaan|corporate development|chief of staff/],
  ["commercial strategy", /commercial|komersial|pricing|sales|business development|category|marketing|revenue/],
  ["business analyst", /analy|analis|business intelligence|operations|operasi/],
];
export const kindOf = (role: string): Kind | null => KIND_WORDS.find(([, words]) => words.test(normalise(role)))?.[0] ?? null;

/** Turns each person's targets into counts. */
export function interestsOf(people: { targetRoles: string[]; targetCountries: string[] }[]): Interests {
  const interests: Interests = { kinds: {}, countries: {} };
  for (const { targetRoles, targetCountries } of people) {
    for (const kind of new Set(targetRoles.flatMap((r) => kindOf(r) ?? []))) interests.kinds[kind] = (interests.kinds[kind] ?? 0) + 1;
    for (const c of new Set(targetCountries)) interests.countries[c] = (interests.countries[c] ?? 0) + 1;
  }
  return interests;
}

const dayNumber = (now: Date) => Math.floor(now.getTime() / 86_400_000);

/**
 * The searches of one day. Two thirds go through the whole week's list in order, so that all of it has its turn. The rest
 * goes to what people here want most, a different part of it each day.
 */
export function planDay(now: Date, limit: number, interests: Interests = { kinds: {}, countries: {} }): PlannedQuery[] {
  if (limit < 1) return [];
  const day = dayNumber(now);
  const year = intakeYear(now);
  const list = weekOfQueries(Math.floor(day / WEEK), year);
  const wish = (q: PlannedQuery) => (interests.kinds[q.kind] ?? 0) * (interests.countries[q.country] ?? 0);
  const boards = ["linkedin", "glints", "jobstreet", "company"] as const;
  const wished = KINDS.flatMap((kind) => Object.keys(interests.countries).flatMap((country) => boards.flatMap((target) => planned(target, kind, country, year, day) ?? [])))
    .filter((q) => wish(q) > 0)
    .sort((a, b) => wish(b) - wish(a) || (a.query < b.query ? -1 : 1));

  const round = Math.min(limit - (wished.length ? Math.floor(limit / 3) : 0), list.length);
  const chosen = new Map<string, PlannedQuery>();
  const take = (from: PlannedQuery[], count: number) => {
    const goal = chosen.size + count;
    for (let i = 0; i < from.length && chosen.size < goal; i++) {
      const q = from[(day * count + i) % from.length]!;
      if (!chosen.has(q.query)) chosen.set(q.query, q);
    }
  };
  // Neighbours in the list are alike, so a day steps through it instead of taking a run of one kind.
  const spread = list.map((q, i) => ({ q, at: (i * 7) % list.length })).sort((a, b) => a.at - b.at || (a.q.query < b.q.query ? -1 : 1));
  take(spread.map((s) => s.q), round);
  take(wished, limit - round);
  return [...chosen.values()].slice(0, limit);
}

/** The searches for one person's own words, the most useful first. Only the role and the country they typed are used. */
export function widerQueries({ role, country }: { role: string; country: string | null }, now: Date): PlannedQuery[] {
  // Search operators belong to the plan, not to what is typed.
  const words = role.replace(/["():\\]|(^|\s)-+(?=\S)/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  const kind = kindOf(role) ?? "graduate programmes";
  const where = country ?? "ID";
  const board: SearchTarget = where === "ID" ? "glints" : where === "SG" || where === "MY" ? "jobstreet" : "company";
  return (["linkedin", board, ...(board === "company" ? [] : ["company" as const])] as SearchTarget[]).flatMap((target) => {
    const base = planned(target, kind, where, intakeYear(now));
    if (!base) return [];
    if (target === "company") return [{ ...base, query: `${words} ${countryLabel(where)} careers apply ${NOT_EMPLOYERS.map((host) => `-site:${host}`).join(" ")}` }];
    return [{ ...base, query: `site:${SITES[target](where)} ${words}${target === "linkedin" ? ` ${CITY[where] ?? countryLabel(where)}` : ""}` }];
  });
}

/** What a logged search was about. */
export function targetOf(query: string): SearchTarget | null {
  const site = /^site:(\S+)/.exec(query)?.[1];
  if (!site) return query.includes(" -site:") ? "company" : null;
  if (site === WORKDAY) return "company";
  return (["linkedin", "indeed", "glassdoor", "glints", "jobstreet"] as const satisfies readonly Platform[]).find((p) => site.includes(`${p}.`)) ?? null;
}
