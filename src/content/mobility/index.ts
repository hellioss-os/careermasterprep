import type { Market } from "@/lib/domain/mobility";

export type OfficialPage = {
  country: Market;
  /** Title of the page as it was on the day it was read. */
  title: string;
  publisher: string;
  url: string;
  /** YYYY-MM-DD */
  readOn: string;
  /** What the page is about, without amounts, durations or other figures that change. */
  description: string;
  kind: "work" | "after_study" | "register";
};

const readOn = "2026-12-26";

/** For orientation only. The pages decide, not these sentences, and none of this is legal advice. */
export const OFFICIAL_PAGES: OfficialPage[] = [
  {
    country: "SG",
    title: "Employment Pass",
    publisher: "Ministry of Manpower, Singapore",
    url: "https://www.mom.gov.sg/passes-and-permits/employment-pass",
    readOn,
    description: "A pass for foreign professionals, managers, executives and technicians to work in Singapore. The employer applies for it and first has to consider all jobseekers fairly.",
    kind: "work",
  },
  {
    country: "SG",
    title: "Eligibility for Employment Pass",
    publisher: "Ministry of Manpower, Singapore",
    url: "https://www.mom.gov.sg/passes-and-permits/employment-pass/eligibility",
    readOn,
    description: "Explains the two stages of the check: a qualifying salary that depends on age, and the points-based COMPASS framework unless an exemption applies.",
    kind: "work",
  },
  {
    country: "GB",
    title: "Skilled Worker visa",
    publisher: "GOV.UK",
    url: "https://www.gov.uk/skilled-worker-visa",
    readOn,
    description: "A visa for an eligible job with an employer approved by the Home Office. It needs a confirmed job offer and a certificate of sponsorship from that employer.",
    kind: "work",
  },
  {
    country: "GB",
    title: "Graduate visa",
    publisher: "GOV.UK",
    url: "https://www.gov.uk/graduate-visa",
    readOn,
    description: "Permission to stay in the UK for a limited time after completing an eligible course there. The person has to be in the UK on a student visa when they apply.",
    kind: "after_study",
  },
  {
    country: "GB",
    title: "Register of licensed sponsors: workers",
    publisher: "GOV.UK",
    url: "https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers",
    readOn,
    description: "The list of organisations licensed to sponsor workers. Being on it does not mean that an employer sponsors a particular vacancy.",
    kind: "register",
  },
  {
    country: "IE",
    title: "Critical Skills Employment Permit",
    publisher: "Department of Enterprise, Tourism and Employment, Ireland",
    url: "https://enterprise.gov.ie/en/what-we-do/workplace-and-skills/employment-permits/permit-types/critical-skills-employment-permit/",
    readOn,
    description: "A permit for occupations that are in short supply in Ireland. It depends on the occupation, the pay and the job offer.",
    kind: "work",
  },
  {
    country: "IE",
    title: "Types of residence permission for non-EEA nationals",
    publisher: "Citizens Information, Ireland",
    url: "https://www.citizensinformation.ie/en/moving-country/moving-to-ireland/rights-of-residence-in-ireland/types-residence-permission-non-eea-nationals/",
    readOn,
    description: "Includes the Third Level Graduate Scheme, under which people from outside the EEA with an Irish degree may be allowed to stay for a time to look for work.",
    kind: "after_study",
  },
  {
    country: "DE",
    title: "EU Blue Card in Germany",
    publisher: "European Commission, EU Immigration Portal",
    url: "https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/eu-blue-card/eu-blue-card-germany_en",
    readOn,
    description: "A residence permit for highly qualified work. It needs a contract or binding job offer that fits the person's qualification and meets a salary threshold.",
    kind: "work",
  },
  {
    country: "DE",
    title: "Opportunity Card: Requirements and Points System",
    publisher: "Make it in Germany, the German government's portal",
    url: "https://www.make-it-in-germany.com/en/visa-recognition/opportunity-card/job-search",
    readOn,
    description: "A permit to come to Germany and look for a job without having an offer first. It depends on qualifications and proof of support.",
    kind: "work",
  },
  {
    country: "DE",
    title: "Student in Germany",
    publisher: "European Commission, EU Immigration Portal",
    url: "https://home-affairs.ec.europa.eu/policies/migration-and-asylum/eu-immigration-portal/student-germany_en",
    readOn,
    description: "Includes what happens after a degree in Germany: the residence permit may be extended for a time to look for a job that fits the qualification.",
    kind: "after_study",
  },
  {
    country: "NL",
    title: "Highly skilled migrant",
    publisher: "Immigration and Naturalisation Service (IND), Netherlands",
    url: "https://ind.nl/en/residence-permits/work/highly-skilled-migrant",
    readOn,
    description: "A residence permit for highly skilled work. Only an employer recognised by the IND can apply for it.",
    kind: "work",
  },
  {
    country: "NL",
    title: "Residence permit for orientation year",
    publisher: "Immigration and Naturalisation Service (IND), Netherlands",
    url: "https://ind.nl/en/residence-permits/work/residence-permit-for-orientation-year",
    readOn,
    description: "A permit to look for work in the Netherlands after graduation, a doctorate or research.",
    kind: "after_study",
  },
  {
    country: "AU",
    title: "Temporary Graduate visa (subclass 485)",
    publisher: "Department of Home Affairs, Australia",
    url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/temporary-graduate-485",
    readOn,
    description: "A temporary visa that lets international students live, study and work in Australia after they have finished their studies.",
    kind: "after_study",
  },
  {
    country: "AU",
    title: "Skills in Demand visa (subclass 482)",
    publisher: "Department of Home Affairs, Australia",
    url: "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/skills-in-demand-visa-subclass-482",
    readOn,
    description: "A temporary visa with which an employer sponsors a suitably skilled worker for a position it cannot fill with a suitably skilled Australian.",
    kind: "work",
  },
];

export const pagesFor = (country: string) => OFFICIAL_PAGES.filter((p) => p.country === country);
/** The official page on staying to work after a degree in that country, where there is such a route. */
export const graduateRoute = (country: string) => OFFICIAL_PAGES.find((p) => p.country === country && p.kind === "after_study") ?? null;
