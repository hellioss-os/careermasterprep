import type { CareerSite } from "@/lib/discovery/types";

const VERIFIED = "2026-12-27";

type More = Partial<Pick<CareerSite, "pages" | "ukRegisterName" | "lists">>;
const site = (board: string, company: string, sector: CareerSite["sector"], sitemaps: string[], more: More = {}): CareerSite => ({
  adapter: "careers",
  board,
  company,
  sector,
  platform: sitemaps[0]!.includes(".myworkdayjobs.com/") ? "workday" : "company",
  sitemaps,
  pages: /\/job\//,
  verifiedOn: VERIFIED,
  ...more,
});
const workday = (host: string, board: string, company: string, sector: CareerSite["sector"], names: string[], more: More = {}) =>
  site(board, company, sector, names.map((name) => `https://${host}.myworkdayjobs.com/${name}/siteMap.xml`), more);

/**
 * Employers whose own site let this app read its sitemap and its vacancies from end to end on the day above. An employer
 * is here because of the work it offers. It says nothing about whether it sponsors anyone.
 */
export const CAREER_SITES: CareerSite[] = [
  workday("pwc.wd3", "pwc", "PwC", "consulting", ["Global_Campus_Careers", "Global_Strategyand_Careers", "Global_Experienced_Careers"]),
  site("ey", "EY", "consulting", ["https://careers.ey.com/sitemap.xml"]),
];
