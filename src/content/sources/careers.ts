import type { CareerSite } from "@/lib/discovery/types";

const VERIFIED = "2026-12-27";

type More = Partial<Pick<CareerSite, "pages" | "ukRegisterName" | "lists" | "brands" | "country">>;
const site = (board: string, company: string, sector: CareerSite["sector"], sitemaps: string[], more: More = {}): CareerSite => ({
  adapter: "careers",
  board,
  company,
  sector,
  platform: sitemaps[0]!.includes(".myworkday") ? "workday" : "company",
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
  // Consulting and advisory
  workday("pwc.wd3", "pwc", "PwC", "consulting", ["Global_Campus_Careers", "Global_Strategyand_Careers", "Global_Experienced_Careers"], { ukRegisterName: "PricewaterhouseCoopers LLP" }),
  site("pwc-uk", "PwC UK", "consulting", ["https://jobs.pwc.co.uk/uk/en/sitemap.xml"], { country: "GB", ukRegisterName: "PricewaterhouseCoopers LLP" }),
  site("pwc-de", "PwC Germany", "consulting", ["https://jobs.pwc.de/de/en/sitemap.xml"]),
  site("ey", "EY", "consulting", ["https://careers.ey.com/sitemap.xml"], { ukRegisterName: "Ernst & Young" }),
  site("deloitte-sea", "Deloitte Southeast Asia", "consulting", ["https://jobs.sea.deloitte.com/sitemap.xml"]),
  site("deloitte-au", "Deloitte Australia", "consulting", ["https://jobs.deloitte.com.au/sitemap.xml"]),
  site("deloitte-de", "Deloitte Germany", "consulting", ["https://jobs.deloitte.de/sitemap.xml"], { country: "DE" }),
  workday("deloitteie.wd3", "deloitte-ie", "Deloitte Ireland", "consulting", ["Early_Careers", "experienced_professionals"]),
  site("bcg", "Boston Consulting Group", "consulting", ["https://careers.bcg.com/global/en/sitemap_index.xml"], { ukRegisterName: "The Boston Consulting Group UK LLP" }),
  workday("kearney.wd504", "kearney", "Kearney", "consulting", ["External"], { ukRegisterName: "A T Kearney Limited" }),
  site("marsh", "Marsh McLennan", "consulting", ["https://careers.marsh.com/global/en/sitemap_index.xml"], { brands: true }),
  site("accenture", "Accenture", "consulting", ["sg-en", "id-en", "my-en", "au-en", "gb-en", "ie-en", "nl-en", "hk-en"].map((c) => `https://www.accenture.com/${c}/jobpostings-sitemap.xml`), {
    pages: /\/careers\/jobdetails\?id=/,
    ukRegisterName: "Accenture (UK) Limited",
  }),
  site("capgemini", "Capgemini", "consulting", ["https://careers.capgemini.com/sitemap.xml"], { ukRegisterName: "Capgemini UK PLC" }),
  workday("fticonsulting.wd108", "fti", "FTI Consulting", "consulting", ["FTIConsultingCareers", "CompassLexeconCareers"], { ukRegisterName: "FTI Consulting LLP" }),
  workday("rsmaus.wd105", "rsm-au", "RSM Australia", "consulting", ["RSMCareers"]),
  site("wtw", "WTW", "consulting", ["https://careers.wtwco.com/sitemap.xml"], { pages: /\/jobs\/./ }),
  site("gartner", "Gartner", "research", ["https://jobs.gartner.com/sitemap.xml"], { pages: /\/jobs\/job\//, ukRegisterName: "Gartner UK Limited" }),

  // Consumer goods and retail
  site("unilever", "Unilever", "consumer goods", ["https://careers.unilever.com/sitemap.xml"], { ukRegisterName: "Unilever UK Limited" }),
  site("pg", "Procter & Gamble", "consumer goods", ["https://www.pgcareers.com/global/en/sitemap_index.xml"], { ukRegisterName: "Procter & Gamble Limited" }),
  site("nestle", "Nestlé", "consumer goods", ["https://jobdetails.nestle.com/sitemap.xml"], { ukRegisterName: "Nestle UK Limited" }),
  site("loreal", "L'Oréal", "consumer goods", ["https://careers.loreal.com/sitemap.xml"], { ukRegisterName: "L'Oreal UK Ltd" }),
  site("mars", "Mars", "consumer goods", ["https://careers.mars.com/global/en/sitemap_index.xml"]),
  site("reckitt", "Reckitt", "consumer goods", ["https://careers.reckitt.com/sitemap.xml"], { ukRegisterName: "Reckitt Benckiser Group Plc" }),
  site("pmi", "Philip Morris International and Sampoerna", "consumer goods", ["https://join.pmicareers.com/gb/en/sitemap_index.xml", "https://join.pmicareers.com/earlycareers/gb/en/sitemap.xml"], { ukRegisterName: "Philip Morris Limited" }),
  site("bat", "British American Tobacco", "consumer goods", ["https://careers.bat.com/sitemap.xml"], { ukRegisterName: "British American Tobacco Plc" }),
  site("colgate", "Colgate-Palmolive", "consumer goods", ["https://jobs.colgate.com/sitemap.xml"]),
  workday("coke.wd1", "coca-cola", "The Coca-Cola Company", "consumer goods", ["coca-cola-careers"]),
  workday("pzcussons.wd3", "pz-cussons", "PZ Cussons", "consumer goods", ["CareersPZCussons"], { ukRegisterName: "PZ Cussons Plc" }),
  workday("diageo.wd3", "diageo", "Diageo", "consumer goods", ["Diageo_Careers"], { ukRegisterName: "Diageo plc" }),
  site("mondelez", "Mondelez International", "consumer goods", ["https://wd3.myworkdaysite.com/recruiting/mdlz/External/siteMap.xml"], { ukRegisterName: "Mondelez UK Limited" }),
  workday("kalbe.wd102", "kalbe", "Kalbe", "health", ["External"]),
  workday("japfa.wd102", "japfa", "Japfa", "consumer goods", ["External"]),
  workday("goldenagri.wd3", "sinar-mas-agribusiness", "Sinar Mas Agribusiness and Food", "consumer goods", ["SMART_Careers", "GAR_InternationalCareers", "SMART_InternationalCareers"]),
  site("ofi", "ofi", "consumer goods", ["https://careers.ofi.com/sitemap.xml"]),
  site("coles", "Coles Group", "consumer goods", ["https://colescareers.com.au/au/en/sitemap.xml"]),

  // Banks, insurers and investors
  site("standard-chartered", "Standard Chartered", "finance", ["https://jobs.standardchartered.com/sitemap.xml"], { ukRegisterName: "Standard Chartered Bank" }),
  site("hsbc", "HSBC", "finance", ["https://portal.careers.hsbc.com/careers/sitemap.xml?domain=hsbc.com"], { ukRegisterName: "HSBC Holdings plc" }),
  site("citi", "Citi", "finance", ["https://jobs.citi.com/sitemap.xml"]),
  site("barclays", "Barclays", "finance", ["https://search.jobs.barclays/sitemap.xml"], { ukRegisterName: "Barclays Bank PLC" }),
  site("ing", "ING", "finance", ["https://careers.ing.com/sitemap.xml"]),
  site("allianz", "Allianz", "finance", ["https://careers.allianz.com/global/en/sitemap_index.xml"]),
  site("zurich", "Zurich Insurance", "finance", ["https://www.careers.zurich.com/sitemap.xml"], { ukRegisterName: "Zurich Insurance Group" }),
  site("anz", "ANZ", "finance", ["https://careers.anz.com/sitemap.xml"]),
  site("gic", "GIC", "finance", ["https://careers.gic.com.sg/sitemap.xml"]),
  site("sgx", "Singapore Exchange", "finance", ["https://careers.sgx.com/sitemap.xml"]),
  site("danamon", "Bank Danamon", "finance", ["https://careers.danamon.co.id/sitemap.xml"]),
  site("mastercard", "Mastercard", "finance", ["https://careers.mastercard.com/us/en/sitemap.xml"], { ukRegisterName: "Mastercard UK Management Services LTD" }),
  workday("ocbc.wd102", "ocbc", "OCBC", "finance", ["External"], { ukRegisterName: "Oversea-Chinese Banking Corporation Ltd" }),
  workday("uobgroup.wd3", "uob", "UOB", "finance", ["UOBExternal"], { ukRegisterName: "United Overseas Bank Ltd" }),
  workday("cba.wd3", "commonwealth-bank", "Commonwealth Bank", "finance", ["CommBank_Careers", "Bankwest_Careers"], { ukRegisterName: "Commonwealth Bank of Australia" }),
  workday("mufgub.wd3", "mufg", "MUFG", "finance", ["MUFG-Careers"], { ukRegisterName: "MUFG Bank, Ltd." }),
  workday("mizuhogroup.wd102", "mizuho", "Mizuho", "finance", ["External"], { ukRegisterName: "Mizuho Bank, Ltd." }),
  workday("hl.wd1", "houlihan-lokey", "Houlihan Lokey", "finance", ["Campus", "Corporate", "Lateral"], { ukRegisterName: "HOULIHAN LOKEY UK LIMITED" }),
  workday("blackstone.wd1", "blackstone", "Blackstone", "finance", ["Blackstone_Campus_Careers"], { ukRegisterName: "Blackstone Europe LLP" }),
  workday("db.wd3", "deutsche-bank", "Deutsche Bank and DWS", "finance", ["DBWebsite", "DWSWebsite"]),
  workday("sunlife.wd3", "sun-life", "Sun Life", "finance", ["Campus", "Experienced-Jobs"]),
  workday("ghr.wd1", "bank-of-america", "Bank of America", "finance", ["lateral-apac", "lateral-emea"], { ukRegisterName: "Bank of America, N.A." }),
  workday("lbg.wd3", "lloyds", "Lloyds Banking Group", "finance", ["LBG_Careers", "Undergraduate_careers", "Graduate_careers"], { ukRegisterName: "Lloyds Bank plc" }),
  workday("lseg.wd3", "lseg", "London Stock Exchange Group", "finance", ["Graduate_Careers", "Careers"], { ukRegisterName: "London Stock Exchange Group plc" }),
  workday("visa.wd5", "visa", "Visa", "finance", ["Visa_Early_Careers", "Visa"]),
  workday("spgi.wd5", "sp-global", "S&P Global", "finance", ["SPGI_Careers"], { ukRegisterName: "S&P Global UK Limited" }),
  workday("statestreet.wd1", "state-street", "State Street", "finance", ["Global"], { ukRegisterName: "State Street Bank and Trust Company" }),
  workday("aia.wd3", "aia", "AIA", "finance", ["AIA_Early_Career_Programme", "External"]),
  workday("prudential.wd3", "prudential", "Prudential and Eastspring", "finance", ["prudential", "prudential_eastspring"]),
  workday("manulife.wd3", "manulife", "Manulife", "finance", ["MFCJH_Jobs"]),
  workday("hkex.wd3", "hkex", "HKEX", "finance", ["HKEXCareerPage"]),

  // Energy, resources, industry and property
  workday("shell.wd3", "shell", "Shell", "energy", ["ShellCareers"]),
  workday("chevron.wd5", "chevron", "Chevron", "energy", ["University", "jobs"]),
  workday("trafigura.wd3", "trafigura", "Trafigura", "energy", ["TrafiguraCareerSite"]),
  site("bhp", "BHP", "energy", ["https://careers.bhp.com/sitemap.xml"]),
  site("orica", "Orica", "engineering", ["https://careers.orica.com/sitemap.xml"]),
  site("st-engineering", "ST Engineering", "engineering", ["https://careers.stengg.com/sitemap.xml"]),
  workday("rollsroyce.wd3", "rolls-royce", "Rolls-Royce", "engineering", ["Intern_Graduate", "professional"], { ukRegisterName: "Rolls-Royce plc" }),
  workday("keppel.wd3", "keppel", "Keppel", "engineering", ["KeppelCareers"]),
  workday("surbanajurong.wd3", "surbana-jurong", "Surbana Jurong", "engineering", ["SJ_Careers"]),
  workday("cw.wd1", "cushman-wakefield", "Cushman & Wakefield", null, ["External"], { ukRegisterName: "Cushman & Wakefield Debenham Tie Leung Limited" }),
  workday("capitaland.wd3", "capitaland", "CapitaLand", null, ["CapitaLandGroup", "CapitalandInvestmentCareers", "CapitaLandDevelopment"]),

  // Technology, telecoms, travel and logistics
  site("singtel", "Singtel", "technology", ["https://groupcareers.singtel.com/sitemap.xml"]),
  site("optus", "Optus", "technology", ["https://careers.optus.com.au/sitemap-977247f2-en.xml"]),
  workday("telstra.wd3", "telstra", "Telstra", "technology", ["Telstra_Careers"]),
  workday("tiketdotcom.wd3", "tiket", "tiket.com", "technology", ["Tiket_Careers"]),
  workday("nttlimited.wd3", "ntt", "NTT DATA", "technology", ["NTT_Careers"]),
  workday("salesforce.wd12", "salesforce", "Salesforce", "technology", ["Futureforce_Internships", "Futureforce_NewGradRoles", "External_Career_Site"], { ukRegisterName: "Salesforce UK Limited" }),
  workday("maersk.wd3", "maersk", "Maersk", "logistics", ["Maersk_Careers"], { ukRegisterName: "Maersk Logistics and Services UK Ltd" }),
  site("kuehne-nagel", "Kuehne+Nagel", "logistics", ["https://careers.kuehne-nagel.com/sitemap.xml"], { ukRegisterName: "Kuehne + Nagel Ltd" }),
  site("dhl", "DHL", "logistics", ["https://careers.dhl.com/apac/en/sitemap_index.xml"]),
  site("singapore-airlines", "Singapore Airlines", "logistics", ["https://careers.singaporeair.com/sitemap.xml"]),

  // Health
  site("gsk", "GSK", "health", ["https://jobs.gsk.com/gb/en/sitemap_index.xml"], { ukRegisterName: "GSK Plc" }),
  site("astrazeneca", "AstraZeneca", "health", ["https://careers.astrazeneca.com/sitemap.xml"], { brands: true, ukRegisterName: "AstraZeneca UK Limited" }),
  site("roche", "Roche", "health", ["https://careers.roche.com/global/en/sitemap_index.xml"], { ukRegisterName: "Roche Products Limited" }),
  workday("jj.wd5", "johnson-johnson", "Johnson & Johnson", "health", ["JJ"]),
  workday("msd.wd5", "msd", "MSD", "health", ["SearchJobs"], { ukRegisterName: "Merck Sharp & Dohme (UK) Limited" }),
  workday("iqvia.wd1", "iqvia", "IQVIA", "health", ["IQVIA"], { ukRegisterName: "IQVIA Limited" }),
  workday("novartis.wd3", "novartis", "Novartis", "health", ["Novartis_Careers"], { ukRegisterName: "Novartis Pharmaceuticals UK Ltd" }),
  workday("sanofi.wd3", "sanofi", "Sanofi", "health", ["SanofiCareers"]),
];
