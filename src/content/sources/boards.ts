import type { Board, Sector } from "@/lib/discovery/types";
import type { SourceAdapter } from "@/lib/domain/discovery";
import type { Market } from "@/lib/domain/mobility";

const VERIFIED = "2026-12-26";

const list =
  (adapter: SourceAdapter) =>
  (board: string, company: string, sector: Sector | null, more: { ukRegisterName?: string; only?: Market[] } = {}): Board => ({ adapter, board, company, sector, verifiedOn: VERIFIED, ...more });
const greenhouse = list("greenhouse");
const lever = list("lever");
const ashby = list("ashby");
const smartrecruiters = list("smartrecruiters");

/** Of the largest employers, only the countries the app is mainly about. */
const NEAR: Market[] = ["ID", "SG", "MY", "AU", "GB", "IE", "NL", "DE"];

/**
 * Employers whose own feed answered and listed suitable work on the day above. An employer is here because of the
 * work it offers. It says nothing about whether it sponsors anyone.
 *
 * Not covered: McKinsey, BCG, Bain, Kearney, L.E.K., Simon-Kucher, Deloitte, EY, KPMG, PwC, Accenture, Capgemini,
 * Unilever, Nestlé, Shopee, Traveloka, Tokopedia and Bukalapak. No board under their usual names answered on Greenhouse,
 * Lever, Ashby or SmartRecruiters that day. Oliver Wyman has a small Lever board with nothing suitable on it.
 *
 * Arbeitnow has an adapter and no entry. Its terms allow viewing for personal use and forbid copying to another
 * server, while its feed invites use with a link back. It stays off until the owner of this app has asked them.
 */
export const BOARDS: Board[] = [
  // Consulting and advisory
  greenhouse("alixpartners", "AlixPartners", "consulting", { ukRegisterName: "AlixPartners UK LLP" }),
  greenhouse("altmansoloncampus", "Altman Solon", "consulting", { ukRegisterName: "Altman Solon LLP" }),
  greenhouse("altmansolonuslp", "Altman Solon", "consulting", { ukRegisterName: "Altman Solon LLP" }),
  greenhouse("artefact", "Artefact", "consulting", { ukRegisterName: "Artefact UK LTD" }),
  greenhouse("baringa", "Baringa", "consulting", { ukRegisterName: "Baringa Partners LLP" }),
  greenhouse("cairneagle", "Cairneagle", "consulting", { ukRegisterName: "Cairneagle Limited" }),
  greenhouse("charlesriverassociates", "Charles River Associates", "consulting", { ukRegisterName: "CRA International (UK) Limited" }),
  greenhouse("keystone", "Keystone", "consulting"),
  greenhouse("konradgroup", "Konrad", "consulting", { ukRegisterName: "Konrad Group U.K. Limited" }),
  greenhouse("systemiq", "Systemiq", "consulting", { ukRegisterName: "SystemiQ Limited" }),
  greenhouse("teneo", "Teneo", "consulting", { ukRegisterName: "Teneo Strategy Limited" }),
  smartrecruiters("AnalysysMason1", "Analysys Mason", "consulting", { ukRegisterName: "Analysys Mason Limited" }),
  smartrecruiters("PAConsulting", "PA Consulting", "consulting"),
  smartrecruiters("RolandBerger", "Roland Berger", "consulting", { ukRegisterName: "Roland Berger" }),
  smartrecruiters("SWGroup", "S&W Group", "finance", { ukRegisterName: "S&W Partners Services Limited" }),
  smartrecruiters("TurnerTownsend", "Turner & Townsend", "consulting", { ukRegisterName: "Turner & Townsend Ltd", only: NEAR }),
  smartrecruiters("AECOM2", "AECOM", "engineering", { ukRegisterName: "AECOM LIMITED", only: NEAR }),
  // Expert networks and research
  greenhouse("alphasights", "AlphaSights", "research", { ukRegisterName: "AlphaSights Ltd" }),
  greenhouse("guidepoint", "Guidepoint", "research", { ukRegisterName: "Guidepoint Global UK Limited" }),
  greenhouse("mintel", "Mintel", "research", { ukRegisterName: "Mintel Group Ltd" }),
  greenhouse("thirdbridge", "Third Bridge", "research", { ukRegisterName: "Third Bridge Group Limited" }),
  smartrecruiters("NielsenIQ", "NielsenIQ", "research"),
  // Public and non-profit
  greenhouse("globalgreengrowthinstitute", "Global Green Growth Institute", "public"),
  smartrecruiters("OECD", "OECD", "public"),
  // Marketing groups
  greenhouse("ogilvy", "Ogilvy", "marketing"),
  greenhouse("oliverseapac", "OLIVER", "marketing"),
  greenhouse("wppmedia", "WPP Media", "marketing", { ukRegisterName: "WPP Media UK Limited" }),
  // Finance
  greenhouse("davinciderivatives", "Da Vinci", "finance"),
  greenhouse("gocardless", "GoCardless", "finance", { ukRegisterName: "GoCardless Limited" }),
  greenhouse("imc", "IMC", "finance"),
  greenhouse("janestreet", "Jane Street", "finance", { ukRegisterName: "Jane Street Europe Limited" }),
  greenhouse("monzo", "Monzo", "finance", { ukRegisterName: "Monzo Bank Ltd" }),
  greenhouse("point72", "Point72", "finance", { ukRegisterName: "Point72 UK Limited" }),
  greenhouse("straitsx", "StraitsX", "finance"),
  greenhouse("towerresearchcapital", "Tower Research Capital", "finance"),
  greenhouse("xendit", "Xendit", "finance"),
  lever("amarbank", "Amar Bank", "finance"),
  lever("crypto", "Crypto.com", "finance", { ukRegisterName: "Foris GFS UK Limited" }),
  ashby("airwallex", "Airwallex", "finance", { ukRegisterName: "Airwallex (UK) Limited" }),
  ashby("moneybox", "Moneybox", "finance", { ukRegisterName: "Digital Moneybox Limited" }),
  ashby("pleo", "Pleo", "finance", { ukRegisterName: "Pleo Technologies Ltd" }),
  ashby("qonto", "Qonto", "finance"),
  ashby("wayflyer", "Wayflyer", "finance", { ukRegisterName: "Wayflyer UK Limited" }),
  smartrecruiters("Bibitid", "Bibit", "finance"),
  smartrecruiters("Cermaticom", "Cermati", "finance"),
  smartrecruiters("Experian", "Experian", "finance", { ukRegisterName: "EXPERIAN LIMITED" }),
  smartrecruiters("Wise", "Wise", "finance"),
  // Technology, commerce and operations
  greenhouse("acommerce", "aCommerce", "technology"),
  greenhouse("airbnb", "Airbnb", "technology", { ukRegisterName: "Airbnb UK Limited" }),
  greenhouse("deliveroo", "Deliveroo", "technology", { ukRegisterName: "Roofoods Ltd t/a Deliveroo" }),
  greenhouse("flexport", "Flexport", "logistics", { ukRegisterName: "Flexport International Limited" }),
  greenhouse("stripe", "Stripe", "technology", { ukRegisterName: "Stripe Payments UK Ltd" }),
  greenhouse("trustpilot", "Trustpilot", "technology", { ukRegisterName: "Trustpilot Ltd" }),
  lever("GoToGroup", "GoTo Group", "technology"),
  lever("atibusinessgroup", "ATI Business Group", null),
  lever("kpler", "Kpler", "energy", { ukRegisterName: "Kpler Limited" }),
  lever("lalamove", "Lalamove", "logistics"),
  lever("ninjavan", "Ninja Van", "logistics"),
  lever("palantir", "Palantir", "technology", { ukRegisterName: "Palantir Technologies UK Limited" }),
  lever("shopback-2", "ShopBack", "technology"),
  lever("veeva", "Veeva Systems", "health", { ukRegisterName: "Veeva Systems UK Ltd" }),
  ashby("bjakcareer", "BJAK", "technology"),
  ashby("enpal", "Enpal", "energy"),
  ashby("faculty", "Faculty", "technology", { ukRegisterName: "Faculty Science Limited" }),
  ashby("notion", "Notion", "technology"),
  ashby("parloa", "Parloa", "technology"),
  ashby("tacto", "Tacto", "technology"),
  ashby("trainline", "Trainline", "technology", { ukRegisterName: "Trainline.com Ltd" }),
  smartrecruiters("Canva", "Canva", "technology", { ukRegisterName: "CANVA UK OPERATIONS LIMITED" }),
  smartrecruiters("CarousellGroup", "Carousell Group", "technology"),
  smartrecruiters("DeliveryHero", "Delivery Hero", "technology"),
  smartrecruiters("Grab", "Grab", "technology"),
  smartrecruiters("PTOttoMenaraGlobalindo1", "PT Otto Menara Globalindo", null),
  smartrecruiters("SiloamCareers", "Siloam Hospitals Group", "health"),
];
