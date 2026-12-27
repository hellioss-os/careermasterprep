import { intakeOver } from "../intake";
import type { SearchOnlyPlatform } from "@/lib/domain/discovery";
import { oneLine, windowAround } from "@/lib/jobs/text";
import { isConsultingFirm } from "../identity";
import { looksRelevant } from "../select";
import { readGlassdoor } from "./glassdoor";
import { readGlints } from "./glints";
import { readIndeed } from "./indeed";
import { readJobStreet } from "./jobstreet";
import { readLinkedIn } from "./linkedin";
import type { BoardReader, Drop, Found, Lead, Reading } from "./types";

export type * from "./types";

const BOARDS: Record<SearchOnlyPlatform, { host: RegExp; read: BoardReader }> = {
  linkedin: { host: /(^|\.)(linkedin\.[a-z]{2,3}|lnkd\.in)$/, read: readLinkedIn },
  indeed: { host: /(^|\.)indeed\.([a-z]{2,4}|com?\.[a-z]{2})$/, read: readIndeed },
  glassdoor: { host: /(^|\.)glassdoor\.([a-z]{2,4}|com?\.[a-z]{2})$/, read: readGlassdoor },
  glints: { host: /(^|\.)glints\.com$/, read: readGlints },
  jobstreet: { host: /(^|\.)(jobstreet\.(com|com?\.[a-z]{2}|com\.[a-z]{2})|seek\.(com\.au|co\.nz|com))$/, read: readJobStreet },
};

/** The board an address belongs to, when it is one the app never requests. */
export function searchOnlyPlatform(address: string): SearchOnlyPlatform | null {
  const host = URL.canParse(address) ? new URL(address).hostname.toLowerCase().replace(/\.+$/, "") : "";
  return (Object.keys(BOARDS) as SearchOnlyPlatform[]).find((p) => BOARDS[p].host.test(host)) ?? null;
}

/** The board keeps the employer's name to itself, or names a site that repeats other employers' vacancies. */
const HIDDEN =
  /^(confidential|private advertiser|anonymous|company|perusahaan (rahasia|dirahasiakan)|undisclosed|n\/a|targetjobs|acca careers|prosple|gradconnection|bright network|milkround|jobgether|lensa|talentify|jobstreet|glints|glassdoor|indeed|kalibrr|dealls|jobs? ?ai|efinancialcareers|gradcracker|student ?circus|hiredly|fastjobs|foundit|loker|archer)\b|\b(careers|jobs)$/i;
/** Enough to recognise the vacancy by. An index sometimes gives a good part of the page, and that is not kept. */
const LONGEST_EXCERPT = 600;
const LONGEST_ADDRESS = 500;
/** Without links and headings. */
const unmarked = (text: string) => text.replace(/[™®©]/g, "");
const plain = (excerpt: string) => windowAround(oneLine(unmarked(excerpt).replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*#]+/g, " ")), 0, LONGEST_EXCERPT);

/** Programmes that train graduates for the business as a whole. A board gives no department that would say more. */
const GENERAL_PROGRAMME =
  /\b(management (trainee|associate|development)|(graduate|leadership|rotational?|associate|future leaders?|early careers?|officer|development) (development )?(programme?|scheme|trainee)|(programme?|scheme) for graduates|MT program|ODP|MDP)\b/i;
const FIRST_JOB = /\b(graduates?|junior|jr|intern(ship)?s?|trainees?|entry[- ]level|placement|apprentice\w*|magang)\b/i;
/** Seen in real results under the name of an analyst or consultant. */
const OTHER_WORK = /\b(asbestos|site analyst|esha|ehs|hse|manufactur\w*|technical analyst|systems? analyst|people (and|&) (operations|culture)|actuari\w*|tax|payroll|insolvency|education consultant|property consultant)\b/i;
const OTHER_PROGRAMME = /\b(technology|tech|IT|digital engineering|engineering|science|medical|law|construction|manufacturing|production|store|outlet|restaurant|kitchen|hotel|buildings?)\b/i;

function problemWith(lead: Pick<Lead, "title" | "company" | "countries" | "level">): Drop | null {
  if (!lead.countries.length) return "no_place";
  // The level comes from the board's own form, which employers often leave as it was, so a title that names a first job outweighs it.
  const senior = /^(Director|Executive|Mid-Senior level)$/.test(lead.level ?? "") && !FIRST_JOB.test(lead.title);
  // A bare "Associate" or "Graduate Programme" is read through what the employer does.
  const department = (isConsultingFirm(lead.company) || GENERAL_PROGRAMME.test(lead.title)) && !OTHER_PROGRAMME.test(lead.title) ? "Consulting" : null;
  return senior || OTHER_WORK.test(lead.title) || !looksRelevant({ title: lead.title, department, countries: lead.countries }) ? "not_relevant" : null;
}

/** What one result of a search index is, using nothing but its address, title and excerpt. */
export function readResult(result: Found): Reading {
  const platform = searchOnlyPlatform(result.url);
  // No vacancy has an address this long, and reading one takes time.
  if (platform && result.url.length > LONGEST_ADDRESS) return { kind: "dropped", platform, reason: "not_a_vacancy" };
  if (!platform) return { kind: "elsewhere", url: result.url };
  const drop = (reason: Drop): Reading => ({ kind: "dropped", platform, reason });
  const excerpt = plain(result.excerpt);
  const url = new URL(result.url);
  url.hostname = url.hostname.toLowerCase();
  const draft = BOARDS[platform].read(url, oneLine(unmarked(result.title)), excerpt);
  if (!draft) return drop("not_a_vacancy");
  if (draft.closed) return { kind: "closed", platform, externalId: draft.externalId };
  const { title, company, closed: _closed, old, ...rest } = draft;
  if (!title || title.length < 3) return drop("no_title");
  if (!company || company.length < 2 || HIDDEN.test(company)) return drop("no_employer");
  if (old || intakeOver(title, new Date().toISOString().slice(0, 10))) return drop("old");
  const lead: Lead = { platform, ...rest, title: title.slice(0, 300), company: company.slice(0, 200), location: rest.location?.slice(0, 300) ?? null, excerpt };
  const problem = problemWith(lead);
  return problem ? drop(problem) : { kind: "lead", lead };
}
