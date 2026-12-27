import type { Evidence, Sponsorship } from "@/lib/domain/mobility";
import { countriesIn } from "@/lib/jobs/places";
import { findRequirements } from "@/lib/jobs/requirements";
import { windowAround } from "@/lib/jobs/text";
import { marketsIn, toCountryCode } from "./countries";
import { FOREIGN_REFUSAL, FOREIGN_SPONSOR, isBesideThePoint, readRights } from "./rights";

/*
 * What a vacancy itself says about sponsorship. The answer stays "unknown" unless the words are plain. Size, fame
 * and offices abroad never count, and neither does a question, a request to applicants, or a "may".
 */

type Reading = "offered" | "refused" | "unsettled";

const SPONSOR = /\bsponsor(s|ed|ing|ship|ships)?\b/i;
/** What makes sponsorship mean a work permit. */
const PERMIT =
  /\b(visas?|work (permits?|pass(es)?|authori[sz]ation|rights?)|employment (pass(es)?|visas?|permits?|authori[sz]ation)|right to work|authori[sz]ed to work|eligib(le|ility) to work|immigration|skilled worker|tier 2|s pass|blue card|certificate of sponsorship|sponsor(ship)? licen[cs]e|(licen[cs]ed|approved) sponsor)\b/i;
/** Sponsorship of studies, events and the like, when no permit is named. */
const OTHER_KIND = /\b(cfa|aca|cima|acca|exams?|qualifications?|courses?|stud(y|ies)|degrees?|mba|tuition|certifications?|events?|sports?|teams?|charit\w+|conferences?|marketing|brand|partnerships?|executive|project|clinical|trials?|funds?|deals?)\b/i;
/** Wording that can only be about people even without the word visa. */
const BARE = /\b(requir\w*|need(s|ing|ed)?|without|provide|offer|offering|able to|unable to|eligible for|consider\w*|future|current(ly)?)\b[^.]{0,45}\bsponsorship\b|\bsponsorship\b[^.]{0,30}\b(not |un)(available|provided|offered)\b|\bsponsor (candidates|applicants|employees|individuals)\b/i;

const ASKS =
  /\?\s*$|\b(please|kindly)\b[^.]{0,30}\b(state|indicate|specify|confirm|let us know|tell us|advise|mention|include|note whether)\b|\b(state|indicate|specify|confirm|let us know|tell us)\b[^.]{0,30}\b(if|whether)\b|\b(do|will|would|are) you\b[^.]{0,60}\bsponsor|\bif you (require|need|would need|will need)\b/i;
/** Sponsorship for some people or in some cases promises this reader nothing. */
const CONDITIONAL =
  /\b(may|might|could|case[- ]by[- ]case|in (some|certain|exceptional|limited) (cases|circumstances|situations)|exceptional(ly)?|not (all|every)|(certain|some|select(ed)?|specific|eligible|qualifying|exceptional|outstanding) (roles?|positions?|candidates?|applicants?|locations?|countries)|where (possible|applicable|appropriate|eligible|required)|if (eligible|applicable|possible|you qualify)|subject to|depending on|depends on|at (our|the company[’']?s) discretion|however|but|unless|not guaranteed|cannot guarantee|can[’']?t guarantee|for every|potential(ly)?|consider(ed|ing)?|explore|every reasonable effort|successfully sponsor)\b/i;
const REFUSES = new RegExp(
  [
    // "we cannot offer visa sponsorship", "does not provide sponsorship", "are not able to sponsor visas"
    String.raw`\b(not|cannot|can['’]?t|unable|won['’]?t|don['’]?t|doesn['’]?t|isn['’]?t|aren['’]?t|never|neither|nor|no longer)\b[^.;]{0,70}\bsponsor`,
    // "no visa sponsorship", "without the need for sponsorship"
    String.raw`\b(no|without|zero)\b[^.;]{0,60}\bsponsor(ship|ed|ing)?\b`,
    // "sponsorship is not available", "visa sponsorship: no"
    String.raw`\bsponsorships?\b[^.;]{0,40}\b(not|unavailable|cannot|can['’]?t|isn['’]?t|won['’]?t)\b`,
    String.raw`\bsponsorship\s*[:\-–]\s*no\b`,
    // "candidates who require sponsorship will not be considered"
    String.raw`\b(requir|need)\w*\b[^.;]{0,40}\bsponsorship\b[^.;]{0,60}\b(not|cannot|unable|unfortunately)\b`,
  ].join("|"),
  "i",
);
const OFFERS = new RegExp(
  [
    String.raw`\b(we|we['’]ll|company|firm|employer|[A-Z][\w&]+)\b (will |can |do |does |are able to |are happy to |are willing to |is able to |also |gladly |fully )*(sponsors?|provides?|offers?|supports?|covers?)\b[^.;]{0,60}\bsponsor|\b(we|company|firm|employer) (will |can |do |does |are able to |are happy to |are willing to |also |gladly )*sponsors?\b`,
    String.raw`\bsponsorship\b (is |are |will be |can be |and relocation (support |assistance |package )?(is |are )?|support (is )?)?(also )?(available|provided|offered|included)\b`,
    String.raw`\b(able|happy|willing|open) to (offer|provide|sponsor)\b`,
    String.raw`\b(offer|offers|offering|provide|provides|providing|includ(e|es|ing))\b[^.;]{0,40}\b(visa|work permit|employment pass|skilled worker)\b[^.;]{0,20}\bsponsorship\b`,
    String.raw`\b(visa|work permit|employment pass) sponsorship\s*[:\-–]\s*(yes|available)\b`,
    String.raw`\bvisa sponsorship (and|&|\+|\/) relocation\b|\brelocation (support |assistance |package )?(and|&|\+|\/) visa sponsorship\b`,
    String.raw`\b(company|employer)[- ]sponsored (\w+ )?(visa|work permit|employment pass)\b[^.;]{0,60}\b(provided|offered|available|included)\b`,
    String.raw`\beligible for\b[^.;]{0,20}\b(visa|skilled worker|employment)\b[^.;]{0,20}\bsponsorship\b`,
  ].join("|"),
  "i",
);
/** "We will provide a skilled worker visa", in a sentence that is about sponsoring. */
const GIVES_A_VISA = /\b(provides?|offers?|sponsors?|arranges?|secures?|supports?) (you with )?(an? |the |your )?(skilled worker|work|employment|tier 2) (visas?|permits?|pass(es)?)\b/i;
/** A refusal without the word sponsor: "we are unable to obtain work permits for this role". */
const NO_PERMIT = /\b(we|company|firm)\b[^.;]{0,30}\b(unable|not able|cannot|can['’]?t|do not|don['’]?t|will not|won['’]?t)\b[^.;]{0,20}\b(obtain|secure|provide|offer|arrange|support|apply for|process)\b[^.;]{0,30}\b(work permits?|(work |employment )?visas?|employment pass(es)?)\b/i;
/** What happens to those the government itself turns down says nothing about everyone else. */
const THE_INELIGIBLE = /\b(who|those|if you)\b[^.]{0,20}\b(not|in)\s?eligible\b[^.]{0,30}\b(visa|permit|sponsorship)\b/i;
/** A field of a form with its answer: "Available for Work Visa Sponsorship? Yes". Often in the middle of a long line. */
const FORM_ANSWER = /\b(?:available for |eligible for )?(?:work |employment )?(?:visa|permit) sponsorship(?: available)?\s*[?:]\s*(yes|no)\b(?! (?:longer|one)\b)/gi;
const FORM_BLANK = /\b(?:available for |eligible for )?(?:work |employment )?(?:visa|permit) sponsorship(?: available)?\s*[?:]\s*(?=\p{Lu}|$)/giu;
const FORM_CLEARANCE = /\b(?:government |security )?clearance required\s*[?:]\s*(yes|no)?\b/gi;

/** Work the person would do for others: "You will manage visa sponsorship for employees". */
const DUTY = /\b(you will|you['’]ll|responsib\w+|experience (with|in|of)|knowledge of|familiar\w*|manage|managing|administer\w*|coordinat\w+|advis(e|ing) on|process(es|ing)?)\b[^.;]{0,60}\bsponsor/i;
/** A short line of a benefits list: "Visa sponsorship". */
const LISTED_BENEFIT = /^(visa|work permit|employment pass)( (and|&) relocation)? sponsorship( (support|available|provided|offered|and relocation( support| assistance)?))?$/i;

/** "For engineers only", "for senior hires" and "to EU citizens" promise nothing to this reader. */
const LIMITED = /\bonly\b|\b(limited|restricted|exclusive\w*|reserved) (to|for)\b/i;
const FOR_WHOM = /\bsponsor\w*\b.*?\b(?:for|to)\b\s+(?!\w+\s+(?:visas?|permits?)\b)(.{1,60})/i;
const FOR_ANYONE =
  /^(this|that|all|any(one)?|you\b|your|those|people|individuals|work|live|relocate|move|join|help|enable|hire|bring|a (work|visa)|(the|our|an?|suitable|eligible|qualified|successful|selected|right|relevant|international|overseas|foreign|new|non-\w+|graduate|entry[- ]level|full-time|internship|intern|\s)*\s?(roles?|positions?|jobs?|vacanc(y|ies)|opportunit(y|ies)|candidates?|applicants?|employees|hires|talent|graduates|interns|person|individuals?|team|visas?|uk|united kingdom|eu|us|eligib\w+)\b)/i;
const isLimited = (text: string) => {
  const whom = FOR_WHOM.exec(text)?.[1]?.trim();
  return LIMITED.test(text) || (whom !== undefined && (!FOR_ANYONE.test(whom) || /^(eu|eea|\w+) (citizens|nationals)\b/i.test(whom)));
};

const ABOUT_PERMISSION = /sponsor|visa|permit|passport|citizen|national|residen|clearance|right|authori[sz]|erlaubnis|vergunning|tillstånd|travail/i;
const asksWhoYouAre = (text: string) => {
  const rights = readRights(text);
  return rights?.kind !== "unsettled" ? rights !== null : rights.personal;
};

type Passage = { text: string; reading: Reading };

function passages(description: string): string[] {
  return description.split("\n").flatMap((raw) => {
    const line = raw.replace(/^[\s\-•*·▪●–]+/, "").trim();
    return line ? line.split(/(?<=[a-z\d)][.!?])(?<!\b(?:e\.g|i\.e|etc|vs|no|incl)\.)\s+(?=[A-Z(])/).map((s) => s.trim()) : [];
  });
}

/** "Contingent on eligibility" is true of every permit, so it takes nothing back. */
const LEGAL_CONDITION = /,?\s*\b(subject to|contingent (up)?on|depending on|provided)\b[^.,;]{0,40}\b(eligib\w+|immigration|visa|government|legal)\b[^.,;]{0,30}/gi;
/** Null when the sentence is not about sponsoring a person's right to work. */
export function readSentence(sentence: string): Reading | null {
  let text = sentence.replace(LEGAL_CONDITION, "");
  if (THE_INELIGIBLE.test(text)) return null;
  if (NO_PERMIT.test(text) && !/\bif\b/i.test(text)) return "refused";
  // "We welcome international applications, but we cannot sponsor permits" is a refusal: only one side is about sponsoring.
  const sides = text.split(/\b(?:but|however|although|though)\b/i);
  const speaking = sides.filter((s) => SPONSOR.test(s));
  if (sides.length > 1 && speaking.length === 1 && REFUSES.test(speaking[0]!)) text = speaking[0]!;
  if (FOREIGN_SPONSOR.test(text) && FOREIGN_REFUSAL.test(text)) return "refused";
  if (!SPONSOR.test(text)) return null;
  if (!PERMIT.test(text) && (!BARE.test(text) || OTHER_KIND.test(text))) return null;
  if (DUTY.test(text) && !REFUSES.test(text)) return null;
  if (ASKS.test(text)) return "unsettled";
  // "We do sponsor visas, but not for every role" settles nothing, and neither does "may be available".
  if (CONDITIONAL.test(text)) return /\b(however|but|unless)\b/i.test(text) || !REFUSES.test(text) || /\b(not|cannot|can[’']?t) (all|every|guarantee|be guaranteed)|\bfor every\b|\bsuccessfully sponsor\b|\b(not|un)(able)?[^.]{0,30}\bin (some|certain)\b/i.test(text) ? "unsettled" : "refused";
  if (REFUSES.test(text)) return "refused";
  if (OFFERS.test(text) || GIVES_A_VISA.test(text) || LISTED_BENEFIT.test(text.replace(/[.!]$/, ""))) return isLimited(text) ? "unsettled" : "offered";
  return "unsettled";
}

/** Countries a sentence names, as codes. */
const named = (text: string) => [...new Set([...countriesIn(text).flatMap((name) => toCountryCode(name) ?? []), ...marketsIn(text)])];

export type PostingSource = {
  sourceName: string;
  url: string;
  postedOn: string | null;
  checkedOn: string;
  countries: string[];
};

export const ALSO_ASKS_RIGHTS = "The vacancy also asks for an existing right to work. Ask the employer which applies to you.";
/** For a line with a word such as visa, nationality or clearance that no rule settles. */
export const UNREAD = "The app could not read this line about permits, nationality or clearance for certain.";
const MENTIONED = "The vacancy mentions sponsorship without saying whether this role has it.";
const MIXED = "The vacancy says different things about sponsorship.";
const WISHED = "The vacancy names this as a wish, not as a rule.";

export type RightsRule = "citizens" | "citizens_or_pr" | "clearance" | "right_to_work";
/** The order is how strictly each one shuts people out. */
const RIGHTS_CLAIMS: [RightsRule, string][] = [
  ["citizens", "The vacancy asks for citizens."],
  ["citizens_or_pr", "The vacancy asks for citizens or permanent residents."],
  ["clearance", "The vacancy asks for security clearance or for years of residence."],
  ["right_to_work", "The vacancy asks for an existing right to work."],
];
const LIMITED_TO_CITIZENS = "The vacancy limits sponsorship to citizens of certain places.";

/** How strict the vacancy is about work rights and the line that says so, told from the claims this file wrote. */
export function rightsEvidence(sponsorship: Sponsorship): { rule: RightsRule; evidence: Evidence } | null {
  if (sponsorship.status !== "authorization_required" && sponsorship.status !== "none") return null;
  for (const evidence of sponsorship.evidence) {
    const rule = evidence.claim === LIMITED_TO_CITIZENS ? "citizens" : RIGHTS_CLAIMS.find(([, claim]) => claim === evidence.claim)?.[0];
    if (rule) return { rule, evidence };
  }
  return null;
}
export const rightsRule = (sponsorship: Sponsorship): RightsRule | null => rightsEvidence(sponsorship)?.rule ?? null;

/** Permission that is enough where a line also names citizens: "a citizen or hold a valid visa". */
const OR_A_PERMIT = /\bor\b[^.]{0,60}\b(permit|visa|(right|permissions?) to (live and )?work|work(ing)? rights|authori[sz]ed|eligible to work|pass)\b/i;

export function readSponsorship(description: string, source: PostingSource): Sponsorship {
  const { countries } = source;
  /** "We cannot sponsor visas in the US" says nothing about a vacancy in London. */
  const concerns = (text: string) => {
    const at = named(text);
    return !at.length || !countries.length || at.some((c) => countries.includes(c));
  };
  const evidence = (claim: string, text: string): Evidence => {
    const at = named(text).filter((c) => countries.includes(c));
    const place = at.length === 1 ? at[0]! : countries.length === 1 ? countries[0]! : "";
    return { claim, excerpt: windowAround(text, Math.max(0, text.search(ABOUT_PERMISSION)), 500), sourceName: source.sourceName, sourceUrl: source.url, sourceDate: source.postedOn, checkedOn: source.checkedOn, jurisdiction: place };
  };

  const found: Passage[] = [...description.matchAll(FORM_ANSWER)].map((m) => ({ text: m[0], reading: /yes$/i.test(m[0]) ? "offered" : "refused" }));
  const demands: { rule: RightsRule; claim: string; text: string }[] = [];
  // The fields are read. What is left is read as sentences.
  const all = passages(description.replace(FORM_ANSWER, "\n").replace(FORM_BLANK, "\n").replace(FORM_CLEARANCE, "\n"));
  // A bare field does not say which clearance or who can get it, so it is shown and rules nobody out.
  const unread: { text: string; wish: boolean }[] = [...description.matchAll(FORM_CLEARANCE)].filter((m) => /yes$/i.test(m[0])).map((m) => ({ text: m[0], wish: false }));
  all.forEach((text, i) => {
    const reading = readSentence(text);
    const here = concerns(text);
    if (reading && here) {
      // "We sponsor visas. However, we cannot do this for every role." The second sentence takes the first one back.
      const next = all[i + 1] ?? "";
      const taken = reading === "offered" && /^(however|but|unfortunately|that said|please note|note that|this (depends|is subject))\b/i.test(next);
      found.push(taken ? { text: `${text} ${next}`, reading: "unsettled" } : { text, reading });
    }
    const rights = THE_INELIGIBLE.test(text) ? null : readRights(text);
    // Work done for others: "You will manage visa sponsorship for employees".
    if (!rights || DUTY.test(text)) return;
    if (rights.kind === "wish") unread.push({ text, wish: true });
    else if (rights.kind === "unsettled") {
      if (!reading && !/:$/.test(text)) unread.push({ text, wish: false });
    } else if (here) {
      if (!reading || rights.kind !== "right_to_work") demands.push({ rule: rights.kind, claim: RIGHTS_CLAIMS.find(([rule]) => rule === rights.kind)![1], text });
    } else if (!reading) unread.push({ text, wish: false });
  });

  // The job check reads the same text with its own rules, which know headings and preferences.
  const asked = findRequirements(description).workAuthorization;
  if (asked && !asked.preferred && concerns(asked.quote) && readRights(asked.quote)?.kind !== "wish" && !isBesideThePoint(asked.quote) && !THE_INELIGIBLE.test(asked.quote) && asked.quote.search(FORM_CLEARANCE) === -1) {
    const rule = asked.rule !== "right_to_work" && OR_A_PERMIT.test(asked.quote) ? "right_to_work" : asked.rule;
    const claim = SPONSOR.test(asked.quote) ? LIMITED_TO_CITIZENS : RIGHTS_CLAIMS.find(([r]) => r === rule)![1];
    if (!readSentence(asked.quote) || rule !== "right_to_work") demands.push({ rule, claim, text: asked.quote });
  }
  const order = (rule: RightsRule) => RIGHTS_CLAIMS.findIndex(([r]) => r === rule);
  const strict = demands.sort((a, b) => order(a.rule) - order(b.rule))[0];
  const settledTexts = new Set(demands.map((d) => d.text));
  const open = unread.filter((u, i) => !settledTexts.has(u.text) && unread.findIndex((o) => o.text === u.text) === i);
  const shown = [...open.filter((u) => !u.wish), ...open.filter((u) => u.wish)].slice(0, 3).map((u) => evidence(u.wish ? WISHED : UNREAD, u.text));

  const offered = found.filter((p) => p.reading === "offered");
  const refused = found.filter((p) => p.reading === "refused");
  const unsettled = found.filter((p) => p.reading === "unsettled");
  const several = countries.length > 1;

  if (offered.length && !refused.length && !unsettled.some((p) => CONDITIONAL.test(p.text) || isLimited(p.text)) && (!strict || strict.rule === "right_to_work")) {
    const said = offered.slice(0, 3).map((p) => evidence("The vacancy says sponsorship is available.", p.text));
    // Both sentences often stand side by side, and leaving one out would give half the picture.
    if (strict) said.push(evidence(ALSO_ASKS_RIGHTS, strict.text));
    return { status: "explicit", evidence: [...said, ...shown].slice(0, 6) };
  }
  if (refused.length && !offered.length) {
    // A refusal for one of several countries leaves the others open.
    const part = several && refused.every((p) => named(p.text).length && countries.some((c) => !named(p.text).includes(c)));
    if (!part) {
      const said = refused.slice(0, 3).map((p) => evidence("The vacancy says it does not sponsor.", p.text));
      if (strict && strict.rule !== "right_to_work") said.push(evidence(strict.claim, strict.text));
      return { status: "none", evidence: said };
    }
  }
  if (strict && (!found.length || strict.rule !== "right_to_work")) return { status: "authorization_required", evidence: [evidence(strict.claim, strict.text)] };
  return {
    status: "unknown",
    evidence: [...[...offered, ...refused, ...unsettled].slice(0, 3).map((p) => evidence(offered.length && refused.length ? MIXED : MENTIONED, p.text)), ...(strict ? [evidence(ALSO_ASKS_RIGHTS, strict.text)] : []), ...shown].slice(0, 6),
  };
}

export type RegisterEntry = { name: string; town: string; rating: string };
export type Register = { url: string; date: string | null; entries: RegisterEntry[] };

/**
 * Adds an official register entry to a vacancy in the United Kingdom. It can only turn "unknown" into "possible":
 * it never overrides what the vacancy says, and it never becomes a promise.
 */
export function withRegister(sponsorship: Sponsorship, entry: RegisterEntry | null, register: Pick<Register, "url" | "date">, checkedOn: string, countries: string[]): Sponsorship {
  if (!entry || sponsorship.status !== "unknown" || !countries.includes("GB")) return sponsorship;
  // A licence cannot help where the vacancy may turn on who the person is.
  if (sponsorship.evidence.some((e) => e.claim === UNREAD && asksWhoYouAre(e.excerpt))) return sponsorship;
  return {
    status: "possible",
    evidence: [
      ...sponsorship.evidence,
      {
        claim: `${entry.name}${entry.town ? `, ${entry.town},` : ""} is on the official register of licensed sponsors for the Skilled Worker route. A licence is not an offer to sponsor this vacancy, so ask the employer.`.slice(0, 300),
        excerpt: "",
        sourceName: "UK register of licensed sponsors",
        sourceUrl: register.url,
        sourceDate: register.date,
        checkedOn,
        jurisdiction: "GB",
      },
    ],
  };
}

/** "Visa requires three days in the office" is about the employer of that name. It is written differently while the rules read it, and put back. */
const NAMED_VISA = /\bVisa\b(?! (sponsor|requirement|status|holder|applica|support|waiver|type|restrict|category|process))/g;
export function sponsorshipIn(company: string | null, description: string, source: PostingSource): Sponsorship {
  if (company?.trim() !== "Visa") return readSponsorship(description, source);
  const found = readSponsorship(description.replace(NAMED_VISA, "Vysa"), source);
  return { ...found, evidence: found.evidence.map((e) => ({ ...e, excerpt: e.excerpt.replaceAll("Vysa", "Visa") })) };
}
