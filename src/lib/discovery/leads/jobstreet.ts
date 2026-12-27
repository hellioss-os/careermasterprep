import { countriesFromText } from "../countries";
import type { BoardReader } from "./types";
import { isCut, withoutSite } from "./written";

const COUNTRY: [RegExp, string][] = [
  [/^(id\.jobstreet\.com|(www\.)?jobstreet\.co\.id)$/, "ID"],
  [/^(sg\.jobstreet\.com|(www\.)?jobstreet\.com\.sg)$/, "SG"],
  [/^(my\.jobstreet\.com|(www\.)?jobstreet\.com\.my)$/, "MY"],
  [/^(www\.)?seek\.com\.au$/, "AU"],
  [/^(www\.)?seek\.co\.nz$/, "NZ"],
];

/** The numbers only go up and a vacancy stays up for a month. In December 2026 the ones the index dated to the last month began at 96,1…. */
const OLDEST = 96_000_000;

/** /job/<number>. The title of the page is "Title | Place | Employer", and only that form tells them apart for certain. */
export const readJobStreet: BoardReader = (url, rawTitle) => {
  const id = /^\/(?:[a-z]{2}\/)?job\/(?:[^/]*-)?(\d{6,})\/?$/.exec(url.pathname)?.[1];
  if (!id) return null;
  const country = COUNTRY.find(([host]) => host.test(url.hostname))?.[1];
  const title = withoutSite(rawTitle);
  const parts = title.split(/\s+\|\s+/);
  const place = parts.at(-2) ?? "";
  // A title with a "|" of its own makes four parts, and then the place has to look like one.
  const sure = !isCut(title) && parts.length >= 3 && (parts.length === 3 || countriesFromText(place).length > 0 || /^[\p{L} .'-]+(, [\p{L} .'-]+)+$/u.test(place));
  const named = sure ? countriesFromText(place) : [];
  return {
    externalId: id,
    url: `https://${url.hostname}${url.pathname.replace(/\/$/, "")}`,
    // The index shows "SEEK" and nothing else for pages of the Australian site.
    title: /^(seek|jobstreet)?$/i.test(title) ? null : sure ? parts.slice(0, -2).join(" | ") : title,
    company: sure ? parts.at(-1)! : null,
    location: sure ? place : null,
    countries: named.length ? named : country ? [country] : [],
    employmentType: null,
    level: null,
    old: Number(id) < OLDEST,
  };
};
