import { countriesFromText } from "../countries";
import type { BoardReader } from "./types";
import { isCut, restore, slugWords, withoutSite } from "./written";

/** Glassdoor's own numbers for places, each seen beside the name of the place in a real result. */
const PLACES: Record<string, string> = { IC2671300: "London, United Kingdom", IC3235921: "Singapore" };

/** /job-listing/<title>-<employer>-JV_..KO0,19_KE20,23.htm?jl=<id>. The numbers say where the title and the employer stand. */
export const readGlassdoor: BoardReader = (url, rawTitle) => {
  const id = /^\d{6,}$/.exec(url.searchParams.get("jl") ?? "")?.[0];
  const path = /^\/(?:[a-z-]+\/)?job-listing\/([^/]+)$/i.exec(url.pathname)?.[1];
  if (!id || !path) return null;
  const title = withoutSite(rawTitle);
  const draft = { title: null as string | null, company: null as string | null, location: null as string | null };
  // "Contoh hiring Graduate Consultant Job in London, England"
  const hiring = isCut(title) ? null : /^(.+?) hiring (.+?)(?: Jobs?)?(?: in (.+))?$/.exec(title);
  const marks = /_KO(\d+),(\d+)_KE(\d+),(\d+)/.exec(path);
  if (marks) {
    const [from, to, start, end] = marks.slice(1).map(Number) as [number, number, number, number];
    const parts = path.slice(0, path.lastIndexOf("-JV"));
    const name = slugWords(parts.slice(start, end));
    const role = slugWords(parts.slice(from, to));
    if (role.length) draft.title = restore(role, [title]).text;
    const employer = restore(name, [title]);
    if (name.length && (employer.seen || !name.some((w) => w.length === 1))) draft.company = employer.text;
    draft.location = PLACES[/_(IC\d+)_/.exec(path)?.[1] ?? ""] ?? null;
  } else if (hiring) {
    draft.title = hiring[2]!;
    draft.company = hiring[1]!;
  }
  if (hiring?.[3]) draft.location = hiring[3];
  // The country of the site is where the reader is, not where the vacancy is.
  const countries = countriesFromText(draft.location ?? draft.title ?? "");
  return { externalId: id, url: `https://${url.hostname}${url.pathname}?jl=${id}`, ...draft, countries, employmentType: null, level: null };
};
