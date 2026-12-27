import type { SearchOnlyPlatform } from "@/lib/domain/discovery";

/** SEEK runs JobStreet under the same terms, so its own sites count as JobStreet. */
const HOSTS: Record<SearchOnlyPlatform, RegExp> = {
  linkedin: /(^|\.)(linkedin\.[a-z.]{2,6}|lnkd\.in)$/,
  indeed: /(^|\.)indeed\.[a-z.]{2,6}$/,
  glassdoor: /(^|\.)glassdoor\.[a-z.]{2,6}$/,
  glints: /(^|\.)glints\.[a-z.]{2,6}$/,
  jobstreet: /(^|\.)(jobstreet|jobsdb|seek)\.[a-z.]{2,6}$/,
};

/** The job board a host belongs to, when it is one the app must never request. */
export function searchOnlyPlatform(hostname: string): SearchOnlyPlatform | null {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  return (Object.keys(HOSTS) as SearchOnlyPlatform[]).find((platform) => HOSTS[platform].test(host)) ?? null;
}
export const isSearchOnly = (hostname: string): boolean => searchOnlyPlatform(hostname) !== null;
