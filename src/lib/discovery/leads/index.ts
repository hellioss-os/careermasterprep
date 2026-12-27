import type { SearchOnlyPlatform } from "@/lib/domain/discovery";
import { oneLine } from "@/lib/jobs/text";
import { isConsultingFirm } from "../identity";
import { careerStage, looksRelevant } from "../select";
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

/** The board keeps the employer's name to itself. */
const HIDDEN = /^(confidential|private advertiser|anonymous|company|perusahaan (rahasia|dirahasiakan)|undisclosed|n\/a)\b/i;

/** Programmes that train graduates for the business as a whole. A board gives no department that would say more. */
const GENERAL_PROGRAMME =
  /\b(management (trainee|associate|development)|(graduate|leadership|rotational?|associate|future leaders?|early careers?|officer|development) (development )?(programme?|scheme|trainee)|(programme?|scheme) for graduates|MT program|ODP|MDP)\b/i;
const OTHER_PROGRAMME = /\b(technology|tech|IT|digital engineering|engineering|science|medical|law|construction|manufacturing|production|store|outlet|restaurant|kitchen|hotel)\b/i;

function problemWith(lead: Pick<Lead, "title" | "company" | "countries" | "level">): Drop | null {
  if (!lead.countries.length) return "no_place";
  // The level comes from the board's own form, which employers often leave as it was, so a clear title outweighs it.
  const senior = /^(Director|Executive)$/.test(lead.level ?? "") || (lead.level === "Mid-Senior level" && careerStage(lead.title, null) !== "early");
  // A bare "Associate" or "Graduate Programme" is read through what the employer does.
  const department = (isConsultingFirm(lead.company) || GENERAL_PROGRAMME.test(lead.title)) && !OTHER_PROGRAMME.test(lead.title) ? "Consulting" : null;
  return senior || !looksRelevant({ title: lead.title, department, countries: lead.countries }) ? "not_relevant" : null;
}

/** What one result of a search index is, using nothing but its address, title and excerpt. */
export function readResult(result: Found): Reading {
  const platform = searchOnlyPlatform(result.url);
  if (!platform) return { kind: "elsewhere", url: result.url };
  const drop = (reason: Drop): Reading => ({ kind: "dropped", platform, reason });
  const excerpt = oneLine(result.excerpt);
  const url = new URL(result.url);
  url.hostname = url.hostname.toLowerCase();
  const draft = BOARDS[platform].read(url, oneLine(result.title), excerpt);
  if (!draft) return drop("not_a_vacancy");
  if (draft.closed) return { kind: "closed", platform, externalId: draft.externalId };
  const { title, company, closed: _, ...rest } = draft;
  if (!title || title.length < 3) return drop("no_title");
  if (!company || company.length < 2 || HIDDEN.test(company)) return drop("no_employer");
  const lead: Lead = { platform, ...rest, title: title.slice(0, 300), company: company.slice(0, 200), location: rest.location?.slice(0, 300) ?? null, excerpt };
  const problem = problemWith(lead);
  return problem ? drop(problem) : { kind: "lead", lead };
}
