import type { FitDimensionKey } from "@/lib/domain/fit";

type Skill = {
  name: string;
  dimension: Extract<FitDimensionKey, "analytical" | "leadership">;
  /** How a job post asks for it. */
  asked: RegExp;
  /** How a person's own record shows it. Same as `asked` unless given. */
  shown?: RegExp;
};
const A = "analytical";
const L = "leadership";

/** Chosen for entry-level consulting, consumer goods, technology and strategy roles. */
export const SKILLS: Skill[] = [
  { name: "Excel or spreadsheets", dimension: A, asked: /\b(ms |microsoft )?excel\b(?! (in|at)\b)|\bspreadsheets?\b|\bgoogle sheets\b|\bpivot tables?\b/i, shown: /\bexcel\b|\bspreadsheets?\b|\bgoogle sheets\b|\bpivot tables?\b|\bvlookup\b/i },
  { name: "PowerPoint", dimension: A, asked: /\bpower ?point\b|\bslide decks?\b|\bmicrosoft office\b|\bms office\b/i, shown: /\bpower ?point\b|\bslides?\b|\bdecks?\b|\bms office\b|\bmicrosoft office\b/i },
  { name: "SQL", dimension: A, asked: /\b(my|postgre|no)?sql\b/i },
  { name: "Python", dimension: A, asked: /\bpython\b/i },
  { name: "R", dimension: A, asked: /\bR\b(?=\s?(,|\/|or\b|and\b)\s?([Pp]ython|SQL|SAS|[Ss]tata|SPSS|[Mm]atlab|MATLAB))|([Pp]ython|SQL|SAS|[Ss]tata|SPSS|[Mm]atlab|MATLAB)\s?(,|\/|or|and)\s?\bR\b|\bR programming\b/, shown: /\bR\b(?=$|\s?[,/.;)]|\s(and|or|programming|studio)\b)|\brstudio\b/ },
  { name: "Tableau or Power BI", dimension: A, asked: /\btableau\b|\bpower ?bi\b|\blooker\b|\bdata visuali[sz]ation\b|\bdashboards?\b/i },
  { name: "Statistics software", dimension: A, asked: /\bstata\b|\bspss\b|\bSAS\b|\bmatlab\b/i },
  { name: "Data analysis", dimension: A, asked: /\bdata[- ](analy(sis|tics|se|ze)|driven)|\banaly[sz](e|ing) (large |complex )?(data|datasets?)\b|\banalisis data\b|\bmengolah data\b/i, shown: /\bdata\b.{0,30}\banaly|\banaly[sz]\w*.{0,40}\b(data|survey|responses|transactions|sales)\b|\banalisis data\b|\bregression\b|\bdatasets?\b/i },
  { name: "Quantitative skills", dimension: A, asked: /\bquantitative\b|\bnumerical(ly)?\b|\bnumeracy\b|\bstatistic(s|al)\b|\bstatistik\b/i, shown: /\bquantitative\b|\bstatistic(s|al)\b|\bstatistik\b|\beconometrics\b|\bregression\b|\bcalculus\b|\bmathematics\b/i },
  { name: "Analytical thinking", dimension: A, asked: /\banalytical\b|\bcritical thinking\b|\blogical (thinking|reasoning)\b|\bkemampuan analis\w*\b|\banalitis\b/i, shown: /\banaly[szt]\w*|\bcase (competition|study|studies|challenge)\b|\bresearch(ed)?\b|\banalisis\b/i },
  { name: "Problem solving", dimension: A, asked: /\bproblem[- ]solv(ing|er)\b|\bsolv(e|ing) (\w+ ){0,3}problems?\b|\bpemecahan masalah\b/i, shown: /\bproblem[- ]solv|\bsolved\b|\bcase (competition|study|studies|challenge)\b|\broot[- ]cause\b|\bissue tree\b|\bhypothes[ie]s\b/i },
  { name: "Financial modelling", dimension: A, asked: /\bfinancial model(l?ing|s)?\b|\bvaluations?\b|\bDCF\b/i },
  { name: "Financial analysis", dimension: A, asked: /\bfinancial (analysis|statements?|reporting)\b|\baccounting\b|\bbudgeting\b|\bP&L\b|\banalisis keuangan\b|\bakuntansi\b/i },
  { name: "Forecasting", dimension: A, asked: /\bforecast(s|ing)?\b/i },
  { name: "Market research", dimension: A, asked: /\bmarket (research|analysis|sizing|intelligence)\b|\bprimary research\b|\bdesk research\b|\bcompetit(or|ive) (analysis|intelligence|benchmarking)\b|\bbenchmarking\b|\briset pasar\b/i, shown: /\bmarket (research|analysis|sizing|entry|intelligence)\b|\bcompetitors?\b|\bbenchmark(ed|ing)?\b|\bsurvey(ed|s)?\b|\binterviewed\b|\briset pasar\b/i },
  { name: "Consumer insight", dimension: A, asked: /\bconsumer (insights?|research|behaviou?r)\b|\bcustomer insights?\b|\bshopper (insights?|marketing)\b/i },
  { name: "Brand or trade marketing", dimension: A, asked: /\b(brand|trade|category|digital) (marketing|management)\b|\bgo[- ]to[- ]market\b/i },
  { name: "Supply chain", dimension: A, asked: /\bsupply chain\b|\blogistics\b|\bprocurement\b|\brantai pasok\b/i },
  { name: "Process improvement", dimension: A, asked: /\bprocess (improvement|optimi[sz]ation|mapping|design)\b|\blean six sigma\b|\bsix sigma\b/i },
  { name: "Product management", dimension: A, asked: /\bproduct (management|roadmap|discovery)\b|\buser stories\b|\bA\/B test(s|ing)?\b/i },
  { name: "Programming", dimension: A, asked: /\bjava(script)?\b|\btypescript\b|\bC\+\+|\bsoftware (development|engineering)\b/i },
  { name: "SAP or CRM tools", dimension: A, asked: /\bSAP\b|\bsalesforce\b|\bCRM\b/ },

  { name: "Leadership", dimension: L, asked: /\bleadership (skills?|experience|potential|roles?|qualit\w+|abilit\w+)\b|\b(demonstrated|proven|strong|show) leadership\b|\blead(ing)? (a |small |cross-functional )?(teams?|workstreams?|projects?)\b|\b(jiwa )?kepemimpinan\b/i, shown: /\bled\b|\blead(ing)?\b|\bleader(ship)?\b|\bpresident\b|\bchair(man|person|woman)?\b|\bcaptain\b|\bhead of\b|\bdirector\b|\bfound(ed|er)\b|\bcoordinat(ed|or)\b|\bmanaged (a )?(team|\d+)|\bketua\b|\bmemimpin\b/i },
  { name: "Teamwork", dimension: L, asked: /\bteam ?work(ing)?\b|\bteam player\b|\bcollaborat(e|ive|ion|ing|ively)\b|\bwork(ing)? (well |effectively )?(in|with|as part of) (a |diverse |cross-functional )?teams?\b|\bkerja ?sama( tim)?\b/i, shown: /\bteams?\b|\bcollaborat(ed|ion|ing)\b|\bcommittee\b|\btogether with\b|\bkerja ?sama\b|\btim\b/i },
  { name: "Communication", dimension: L, asked: /\b(interpersonal|communication)( and \w+)? skills?\b|\b(strong|excellent|good|effective|clear) (\w+ ){0,3}communicat(ion|or)\b|\bkomunikasi\b/i, shown: /\bpresent(ed|ing|ation)\b|\bpitched\b|\bwrote\b|\bcommunicat(ed|ion)\b|\bspeaker\b|\bdebat(e|ing)\b|\bfacilitat(ed|or)\b|\binterviewed\b|\bmempresentasikan\b/i },
  { name: "Presenting", dimension: L, asked: /\bpresentation skills?\b|\bpresent(ing)? (\w+ ){0,4}(to|findings|recommendations|results|insights)\b|\bpublic speaking\b|\bpresentasi\b/i, shown: /\bpresent(ed|ing|ation)\b|\bpitched\b|\bspeaker\b|\bpublic speaking\b|\bdebat(e|ing)\b|\bmempresentasikan\b/i },
  { name: "Working with clients or stakeholders", dimension: L, asked: /\bstakeholders?\b|\bclient[- ](facing|service|management|relationships?|engagement)\b|\b(work|working|interact\w*|engage) (closely |directly )?with (\w+ ){0,2}clients?\b/i, shown: /\bstakeholders?\b|\bclients?\b|\bcustomers?\b|\bpartners?\b|\bsponsors?\b/i },
  { name: "Project management", dimension: L, asked: /\bproject management\b|\bmanag(e|ing) (multiple |several )?(projects|priorities)\b|\bmanajemen proyek\b/i, shown: /\bproject (management|manager|lead)\b|\b(managed|ran|delivered|organi[sz]ed|planned) (\w+ ){0,4}(project|event|conference|programme|program|campaign)\b|\bmanajemen proyek\b/i },
  { name: "Negotiation", dimension: L, asked: /\bnegotiat(e|ion|ing)\b|\bnegosiasi\b/i, shown: /\bnegotiat(e|ed|ion|ing)\b|\bnegosiasi\b/i },
];

/** Broad kinds of work, so "Consulting Intern" and "Strategy Analyst" can be compared by the work and not the title. */
export const FIELDS: { name: string; pattern: RegExp }[] = [
  { name: "consulting and strategy", pattern: /\bconsult(ing|ants?|ancy)\b|\badvisory\b|\bstrateg(y|ist|ic)\b|\bbusiness analyst\b|\bcase (competition|challenge)\b|\bkonsult(an|asi)\b|\bstrategi\b/i },
  { name: "brand and marketing", pattern: /\bmarketing\b|\bbrand\b|\bcategory manage|\bsocial media\b|\bcampaigns?\b|\bpemasaran\b/i },
  { name: "sales and retail", pattern: /\bsales\b|\bretail\b|\baccount (executive|manager)\b|\bpenjualan\b/i },
  { name: "data", pattern: /\bdata (analy|scien|engineer)|\bbusiness intelligence\b|\banalytics\b|\banalisis data\b/i },
  { name: "software and product", pattern: /\bsoftware\b|\bdeveloper\b|\bprogrammer\b|\bproduct (manag|owner|analyst)|\bweb app/i },
  { name: "finance", pattern: /\bfinanc(e|ial)\b|\baudit(or)?\b|\baccount(ant|ing)\b|\binvestment\b|\bbank(ing)?\b|\btreasury\b|\bkeuangan\b|\bakuntansi\b/i },
  { name: "operations and supply chain", pattern: /\boperations?\b|\bsupply chain\b|\blogistics\b|\bprocurement\b|\bmanufacturing\b|\boperasional\b/i },
  { name: "people", pattern: /\bhuman resources\b|\bHR\b|\brecruit(er|ment|ing)\b|\btalent (acquisition|management)\b/i },
  { name: "healthcare", pattern: /\bnurs(e|ing)\b|\bdoctor\b|\bclinical\b|\bpharmac(y|ist)\b|\bperawat\b/i },
  { name: "teaching", pattern: /\bteach(er|ing)\b|\btutor(ing)?\b|\blecturer\b|\bguru\b/i },
];
export const fieldsOf = (text: string) => FIELDS.filter((f) => f.pattern.test(text)).map((f) => f.name);
