/*
 * Lines about visas, permits, nationality, residence and clearance, in English, German, Dutch, Swedish, French and
 * Indonesian. A line is either a plain demand, a plain wish, about something else, or not settled. The last kind is
 * never dropped: the person gets to read it.
 */

/** Word edges that also work beside letters such as é and ü. */
const words = (...patterns: string[]) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${patterns.join("|")})(?![\\p{L}\\p{N}])`, "iu");
const any = (...patterns: string[]) => new RegExp(patterns.join("|"), "iu");

/** What the rules can read. Vacancies mainly in another language are shown as not checked. */
export const COVERED_LANGUAGES = ["English", "German", "Dutch", "Swedish", "French", "Indonesian"];

const PEOPLE_OF = "UK|U\\.K\\.|British|Irish|UAE|Emirati|EU|EEA|German|Dutch|French|Swedish|Swiss|Danish|Italian|Spanish|Australian|New Zealand|Singapore(?:an)?|Malaysian|Indonesian|Hong Kong|Japanese|US|foreign";
const CLEARANCE = "(?:security|SC|DV|NATO|UK|MoD|government|this|level of) clearances?|clearance(?= (?:level|is required|preferred))|a clearance|security (?:vetting|check)|SC (?:level )?cleared|BPSS|sicherheits(?:überprüfung|freigabe)|veiligheids(?:screenings?|onderzoek)|säkerhets(?:prövning|klassad)|habilitation (?:de )?sécurité";
const NATIONALITY =
  `(?<!corporate )citizen(?:s|ship)?|nationality|(?:${PEOPLE_OF}) nationals?(?! (?:holiday|security|bank|park|health|insurance|highways|infrastructure))|nationals only|passports?|staatsbürger\\p{L}*|staatsangehörig\\p{L}*|nationalität|pass(?:inhaber|besitzer)\\S*|reisepass\\p{L}*|nationaliteit|paspoort|medborgar\\p{L}*|pass(?=nummer)|nationalité|ressortissante?s?|passeport|WNI|warga negara|kewarganegaraan`;
const RESIDENCE = "residency|permanent residen(?:ts?|ce)|(?:be|been|is|are) (?:a )?residents? (?:in|of)|resident in|settled status";
const PERMIT =
  "visas?|(?:work|residence|employment|working) (?:permits?|pass(?:es)?)|(?:right|rights) to (?:live and )?work|work(?:ing)? rights?|work(?:ing)? authori[sz]ation|authori[sz]ed to (?:work(?! (?:remotely|from home|flexibly|overtime))|be employed)|(?:eligible|entitled|permitted) to (?:live and )?work|work eligibility|immigration (?:support|status|permissions?|sponsorship|restrictions?)|visum|visums|visa-?sponsoring|arbeitserlaubnis\\p{L}*|arbeitsgenehmigung\\p{L}*|aufenthalts(?:titel|erlaubnis|genehmigung|status)|werkvergunning\\p{L}*|verblijfs(?:vergunning|status)\\p{L}*|arbetstillstånd\\p{L}*|uppehållstillstånd\\p{L}*|rätt att (?:bo och )?arbeta|permis de travail|autorisation de travail|titre de séjour|droit de travailler|izin kerja|KITAS";
const TRIGGER = words(CLEARANCE, NATIONALITY, RESIDENCE, PERMIT);
/** Asks that go with who a person is, so a sponsor licence says nothing about them. */
const PERSONAL = words(CLEARANCE, NATIONALITY, RESIDENCE);

/** Statements that these things play no part, warnings about fraud, and other meanings of the words. */
const ELSEWHERE = any(
  String.raw`\b(regardless of|irrespective of|(without|no) (regard|reference|attention|discrimination)|not discriminat|don['’]?t (regard|discriminate)|discriminat\w+ (on|against)|no bearing|forms of diversity|decisions (are )?made on the basis|protected (by|characteristic)|no effect on)`,
  String.raw`auf (der )?(basis|grundlage) von hautfarbe|unabhängig von|ongeacht|utan hänsyn|quels? que soi\w+|sans distinction|tanpa memandang`,
  String.raw`\bE-Verify\b|\b(will|would) (never|not) ask\b|\bvisa (credit |debit |prepaid )?card|\bvisa, mastercard|\bmastercard`,
  String.raw`\bnon-?discrimination\b|\bemployment eligibility verification\b|\bright to work checks?\b|\brequirements? necessary to undertake\b[^.]{0,20}\btravel`,
  String.raw`\b(customs|tax) clearance|\bsubcontract\w* funding`,
);
/** "Improve outcomes for citizens" is about the public, unless the line also makes a demand. */
const ONLY_CITIZENS = words("citizens?");
const DEMAND =
  /\b((limited|restricted|open only) to|must|required?|requires|requirement|mandatory|essential|needs? to|needed|will need|prerequisite|only|have to|holders?|applicants? (are|should)|candidates (that|who) (currently )?(hold|have)|you are an?|eligib\w+|possess)\b|\b(hold|minimum( of)?|at least) \d|\b(müssen|musst|muss|erforderlich|voraussetzung|benötig\w+|gültig\w*|moet|vereist|verplicht|nodig|noodzakelijk|volledig|måste|behöver|krävs|obligatoire|requise?|exigée?|devez|valide|validité|nécessaire|wajib|harus|khusus|hanya)\b/iu;
const WISH =
  /\b(prefer\w*|desirable|advantage\w*|ideally|not essential|nice to have|(a|big|strong) plus|bonus|particularly interested|encouraged?|von Vorteil|wünschenswert|idealerweise|bevorzugt|gewenst|een pré|meriterande|souhaitée?|un (plus|atout))\b/iu;
/** Asked of some people or for some roles. That settles nothing for this vacancy. */
const SOMETIMES = /\b(some|certain) (of our )?(\w+ )?(roles|positions|projects|posts|vacancies|jobs|opportunities)\b|\b(may|might) (need|be|require|matter|affect)\b|\bwhere (required|necessary|applicable|relevant)\b|\bif (required|necessary|you (possess|hold|have))\b|\bdepending on the (role|project)\b|\bfor (\w+[ -]){0,2}(passport|visa|permit) holders\b|\bgegebenenfalls\b/i;
const HELP = /\b(support\w*|assist\w*|help|unterstütz\w*|hilfe|helfen|hulp|helpen|ondersteun\w*|hjälp\w*|aide|accompagn\w*|bantu\w*)\b/iu;

const PASSPORT_OF = new RegExp(`\\b(${PEOPLE_OF}) passport\\b`, "i");
const PERMIT_WORD = words(PERMIT);
const CLEARANCE_WORD = words(CLEARANCE);
const NATIONALITY_WORD = words(NATIONALITY);
const YEARS_THERE = /\b\d+\s?(\+|[-–]\s?\d+)?\s?years?[’']?( of)?( \w+){0,2} residency\b|\bresident\b[^.]{0,40}\b(past|last|for)\b[^.]{0,12}\byears\b/i;
/** "Citizenship and/or a work permit" is met by the permit. */
const OR = /\b(or|oder|of|eller|ou|atau)\b/i;
const SHORT_NATIONAL = new RegExp(`^(be |being |must be )?(an? )?(sole )?(${PEOPLE_OF}) (nationals?|citizens?)\\b.{0,20}$`, "i");
/** "You must hold a British passport, or the correct permissions to live and work there" is met by the permission. */
const OR_MAY_WORK = /\bor\b[^.]{0,70}\bwork(ing)? rights\b|\bor\b[^.]{0,70}\b(permissions?|rights?|permits?|authori[sz]ation|authori[sz]ed|eligible|entitled)\b[^.]{0,20}\b(live|work|reside)\b/i;
const CITIZEN_OR_RESIDENT = /\bcitizens?\b[^.]{0,40}\bor\b[^.]{0,40}\bresiden(cy|ts?)\b|\b(permanent )?residents?\b[^.]{0,20}\bor\b[^.]{0,20}\bcitizens?\b/i;
const FOREIGN_NATIONALITY =
  /staatsbürgerschaft|staatsangehörigkeit|deutsche\w* nationalität|passinhaber|nationaliteit\b.{0,40}\b(bezit\w*|vereist|hebben|verplicht)|\b(bezit\w*|hebt|heeft)\b.{0,40}nationaliteit|\bmedborgare\b|nationalité (française|européenne)|la nationalité/iu;

export type Rights = { kind: "citizens" | "citizens_or_pr" | "clearance" | "right_to_work" } | { kind: "wish" } | { kind: "unsettled"; personal: boolean };

/** The line names such a rule for other people, for some roles, or for another purpose, so it shuts nobody out here. */
export const isBesideThePoint = (line: string): boolean => ELSEWHERE.test(line) || SOMETIMES.test(line);

/** Null when the line has none of these words, or uses them for something else. */
export function readRights(line: string): Rights | null {
  if (!TRIGGER.test(line)) return null;
  let text = line;
  if (ELSEWHERE.test(text)) {
    // "We hire regardless of nationality, but you must hold a work permit" still makes a demand after the "but".
    const rest = text.split(/\b(?:but|however|provided that|aber|maar|men|mais)\b/i).slice(1).join(" ");
    if (!TRIGGER.test(rest) || ELSEWHERE.test(rest)) return null;
    text = rest;
  }
  const others = text.replace(new RegExp(ONLY_CITIZENS.source, "giu"), " ");
  if (!TRIGGER.test(others) && ONLY_CITIZENS.test(text) && !DEMAND.test(text) && !SHORT_NATIONAL.test(text)) return null;

  const unsettled: Rights = { kind: "unsettled", personal: PERSONAL.test(text) };
  if (/\?\s*$/.test(text) || SOMETIMES.test(text)) return unsettled;
  // The OECD "encourages" people from its member countries to apply, and takes no others.
  if (WISH.test(text)) return /ressortissant/i.test(text) ? unsettled : { kind: "wish" };

  const permit = PERMIT_WORD.test(text);
  const demand = DEMAND.test(text);
  const brief = text.length <= 110;
  if (YEARS_THERE.test(text) && demand) return { kind: "clearance" };
  if (OR_MAY_WORK.test(text) && NATIONALITY_WORD.test(text) && demand) return { kind: "right_to_work" };
  if ((PASSPORT_OF.test(text) && (demand || /\bhold\b/i.test(text))) || SHORT_NATIONAL.test(text)) return { kind: "citizens" };
  if (FOREIGN_NATIONALITY.test(text) && (demand || brief)) return { kind: permit && OR.test(text) ? "right_to_work" : "citizens" };
  if (CITIZEN_OR_RESIDENT.test(text) && (demand || brief)) return { kind: "citizens_or_pr" };
  // "You must be a citizen or hold a visa" is met by the visa. Rules for citizens alone are read in requirements.ts.
  if (brief && permit && /\b(citizens?|nationals?)\b[^.]{0,30}\bor\b[^.]{0,20}\b(in possession of|hold(s|ers?|ing)?|having|with|a valid)\b/i.test(text)) return { kind: "right_to_work" };
  if (NATIONALITY_WORD.test(text) && !permit) return unsettled;
  if (CLEARANCE_WORD.test(text)) return demand ? { kind: "clearance" } : unsettled;
  if (permit && !HELP.test(text) && (demand || (brief && /\b(valid|legal(ly)?|full|current)\b/i.test(text)) || (brief && /arbeitserlaubnis|arbeitsgenehmigung/i.test(text)))) return { kind: "right_to_work" };
  return unsettled;
}

/** A refusal to sponsor in a language other than English. */
export const FOREIGN_REFUSAL = any(
  String.raw`\b(kein\w*|nicht|leider)\b[^.;]{0,80}(visa|visum|arbeitserlaubnis|sponsor|sponser)`,
  String.raw`\b(geen|niet)\b[^.;]{0,60}(werkvergunning|visum|visa|sponsor)`,
  String.raw`\b(inte|ingen|tyvärr)\b[^.;]{0,60}(sponsring|sponsra|visum|arbetstillstånd)`,
  String.raw`\b(ne|n['’]\w+)\b[^.;]{0,40}\b(pas|aucune?)\b[^.;]{0,40}(sponsor|parrain|visa|permis de travail)`,
  String.raw`\btidak\b[^.;]{0,40}(sponsor|visa)`,
);
/** Such a refusal has to be about sponsoring, so "you need no visa" is not one. */
export const FOREIGN_SPONSOR = /sponsor(en|n|iser|isons|ing)\b|sponser(n|t)\b|sponsring|sponsra|parrain\w*|mensponsori/iu;
