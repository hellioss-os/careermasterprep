import type { Platform } from "@/lib/domain/discovery";

/** How each platform is reached and what people are told about it. Checked against the live sources on 27 December 2026. */
export type PlatformEntry = {
  way: "feed" | "careers" | "search";
  /** One or two plain sentences for the state it is normally in. */
  note: string;
};

const FEED = "Read from the public feed of each employer on our list, once a day.";
export const PLATFORM_ENTRIES: Record<Platform, PlatformEntry> = {
  company: { way: "careers", note: "Read from employers’ own career sites that allow it. Employers whose sites refuse programs are not covered." },
  workday: { way: "careers", note: "Read from the career sites of employers that use Workday." },
  greenhouse: { way: "feed", note: FEED },
  lever: { way: "feed", note: FEED },
  ashby: { way: "feed", note: FEED },
  smartrecruiters: { way: "feed", note: FEED },
  linkedin: { way: "search", note: "LinkedIn does not let apps read it, so roles come from a search index. You see some of its roles, each with a short excerpt." },
  glints: { way: "search", note: "Glints does not let apps copy its pages, so roles come from a search index. You see some of its roles, each with a short excerpt." },
  jobstreet: { way: "search", note: "JobStreet does not let apps read it. The search index shows single vacancies for Singapore and Malaysia, hardly any for Indonesia, and none by name for SEEK in Australia." },
  glassdoor: { way: "search", note: "Glassdoor does not let apps read it. The search index names some roles with their employer and place, and only those are listed." },
  indeed: { way: "search", note: "Indeed does not let apps read it. The search index rarely names the employer, and a role without an employer is not listed, so expect very few." },
};

/** Systems that serve the career sites of many employers and allow their pages to be read. */
export const EMPLOYER_SYSTEMS: { host: string; platform: Platform }[] = [
  { host: "myworkdayjobs.com", platform: "workday" },
  { host: "myworkdaysite.com", platform: "workday" },
  { host: "greenhouse.io", platform: "greenhouse" },
  { host: "lever.co", platform: "lever" },
  { host: "ashbyhq.com", platform: "ashby" },
  { host: "smartrecruiters.com", platform: "smartrecruiters" },
  { host: "successfactors.com", platform: "company" },
  { host: "successfactors.eu", platform: "company" },
  { host: "oraclecloud.com", platform: "company" },
  { host: "icims.com", platform: "company" },
  { host: "avature.net", platform: "company" },
  { host: "workable.com", platform: "company" },
  { host: "teamtailor.com", platform: "company" },
];
/** Employers' own domains that a search result may lead to. A fixed list, so that no result can send the app to any other address. */
export const EMPLOYER_SITES = [
  "accenture.com", "alvarezandmarsal.com", "bain.com", "bcg.com", "capgemini.com", "deloitte.com", "ey.com", "fticonsulting.com", "kearney.com", "kpmg.com", "lek.com", "oliverwyman.com", "pwc.com", "rolandberger.com", "simon-kucher.com",
  "astra.co.id", "bankmandiri.co.id", "bca.co.id", "danone.com", "dbs.com", "gic.com.sg", "grab.com", "hsbc.com", "jnj.com", "jpmorganchase.com", "loreal.com", "mastercard.com", "nestle.com", "ocbc.com", "pg.com", "sc.com", "schroders.com", "shell.com", "singtel.com", "tiktok.com", "unilever.com", "uobgroup.com",
];
