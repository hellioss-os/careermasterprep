import { countriesFromText } from "../countries";
import type { BoardReader } from "./types";
import { isCut, restore, slugWords, withoutSite } from "./written";

const countryOfHost = (host: string) => {
  const code = /^([a-z]{2})\.indeed\.com$/.exec(host)?.[1]?.toUpperCase();
  return code === "UK" ? "GB" : (code ?? null);
};
/** A name in capitals, up to the words that follow it. */
const NAME = String.raw`((?:[A-Z\d][\p{L}\p{N}&.'’-]*)(?: (?:(?:of|and|&|the|de)\s)?[A-Z\d(][\p{L}\p{N}&.'’()-]*){0,5})`;
const EMPLOYER = [new RegExp(String.raw`\bjob at ${NAME} in `, "u"), new RegExp(String.raw`^${NAME} (?:is|are) (?:currently |now )?(?:hiring|looking for|seeking|recruiting)\b`, "u")];
const NOT_A_NAME = /^(we|our|the|this|it|they|you|there|who|client|company|a|an)\b/i;

/** /viewjob?jk=<id> and /job/<title>-<id>. The index seldom shows the employer, and then the lead cannot be used. */
export const readIndeed: BoardReader = (url, rawTitle, excerpt) => {
  const path = /^\/job\/(?:(.+)-)?([\da-f]{16})\/?$/.exec(url.pathname);
  const id = /^\/(?:m\/)?viewjob\/?$/.test(url.pathname) ? /^[\da-f]{16}$/.exec(url.searchParams.get("jk") ?? "")?.[0] : path?.[2];
  if (!id) return null;
  const title = withoutSite(rawTitle);
  const slug = slugWords(path?.[1] ?? "");
  // "Apply for the Graduate Analyst job in London!"
  const applied = /\bApply for the (.+?) job (?:at .+? )?in ([^!.]+)[!.]/.exec(excerpt);
  const [role = "", place = ""] = title.split(/ - (?=[^-]+$)/);
  const names = !isCut(title) && countriesFromText(place).length > 0;
  const employer = EMPLOYER.map((e) => e.exec(excerpt)?.[1]).find((name) => name && !NOT_A_NAME.test(name));
  const location = applied?.[2] ?? (names ? place : null);
  const country = countryOfHost(url.hostname);
  const named = countriesFromText(location ?? "");
  return {
    externalId: id,
    url: `https://${url.hostname}/viewjob?jk=${id}`,
    title: slug.length ? restore(slug, [title, excerpt]).text : (applied?.[1] ?? (names ? role : isCut(title) ? null : title)) || null,
    company: employer ?? null,
    location,
    countries: named.length ? named : country ? [country] : [],
    employmentType: null,
    level: null,
  };
};
