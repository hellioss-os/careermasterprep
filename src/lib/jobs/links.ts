import { createHash } from "node:crypto";
import { normalise } from "./text";

/** Their terms forbid automated access, so the app keeps the link and asks for the text instead. */
export function isNoFetchSite(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  return /(^|\.)(linkedin|indeed|glassdoor|glints|jobstreet|jobsdb|seek)\.([a-z]{2,4}|com?\.[a-z]{2})$/.test(host) || /(^|\.)lnkd\.in$/.test(host);
}

export function parseJobUrl(value: string): URL | null {
  const text = value.trim();
  if (!text || text.length > 2000 || /\s/.test(text)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`);
    return (url.protocol === "https:" || url.protocol === "http:") && url.hostname.includes(".") ? url : null;
  } catch {
    return null;
  }
}

const TRACKING = /^(utm_.*|mtm_.*|mc_.*|_hs.*|hsa_.*|gclid|gbraid|wbraid|dclid|fbclid|msclkid|yclid|igshid|gh_src|lever-source|lever-origin|trk|trkinfo|trackingid|refid|ref|referrer|recommended_by|originalsubdomain)$/i;

/** The same page always gives the same address: no tracking, no fragment, no trailing slash, parameters in order. */
export function canonicalUrl(url: URL): string {
  const clean = new URL(url);
  // Some career sites put the job itself in the fragment, as in "#/job/12". Dropping that would merge different jobs.
  if (!/^#!?\//.test(clean.hash)) clean.hash = "";
  clean.username = clean.password = "";
  for (const key of new Set(clean.searchParams.keys())) if (TRACKING.test(key)) clean.searchParams.delete(key);
  clean.searchParams.sort();
  clean.pathname = clean.pathname.replace(/(?<!\/)\/+$/, "");
  const text = clean.toString();
  return clean.pathname === "/" && !clean.search && !clean.hash ? text.replace(/\/$/, "") : text;
}

/** Company, title and location as one comparable value, or null when the first two are not both known. */
export function roleKey(job: { company: string | null; title: string | null; location: string | null }): string | null {
  const [company, title, location] = [job.company, job.title, job.location].map(normalise);
  return company && title ? `${company}|${title}|${location}` : null;
}

export function dedupeKey(job: { url: string | null; company: string | null; title: string | null; location: string | null; description: string }): string {
  const url = job.url && parseJobUrl(job.url);
  const role = roleKey(job);
  const key = url ? `url:${canonicalUrl(url).replace(/^https?:\/\//, "")}` : role && `role:${role}`;
  // Postgres cannot index very long values.
  if (key && key.length <= 500) return key;
  const rest = key ?? [job.company, job.title, job.location, job.description].map(normalise).join("|");
  return `sha:${createHash("sha256").update(rest).digest("hex")}`;
}
