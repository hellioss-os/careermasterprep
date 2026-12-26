import type { FactInput } from "@/lib/ai/types";
import { overallFit, type FitDimension, type FitDimensionKey, type FitGate, type JobRequirements } from "@/lib/domain/fit";
import { checkGates, type Applicant, type JobFacts } from "./gates";
import { countriesIn } from "./places";
import { findRequirements, toStored, type Requirements } from "./requirements";
import { fieldsOf, SKILLS } from "./skills";
import { normalise, windowAround } from "./text";

export const DIMENSION_ORDER: FitDimensionKey[] = ["analytical", "experience", "leadership", "career", "logistics"];

export type Assessment = { score: number | null; coverage: number; dimensions: FitDimension[]; gates: FitGate[]; requirements: JobRequirements };

const recordText = (f: FactInput) => `${f.title}. ${f.organization}. ${f.detail}`;

/** The fact in the person's own words, cut to the part that matters. */
export function factText(fact: FactInput, pattern?: RegExp): string {
  const name = [fact.title, fact.organization].filter(Boolean).join(", ");
  const at = pattern ? fact.detail.search(pattern) : 0;
  const detail = fact.detail.replace(/\s+/g, " ").trim();
  return (detail ? `${name}: ${windowAround(detail, Math.max(0, at), 220)}` : name).slice(0, 400);
}

/** Share of the requested skills that a confirmed fact shows. A preferred skill counts half as much. */
function skillDimension(key: "analytical" | "leadership", r: Requirements, facts: FactInput[]): FitDimension {
  const evidence: FitDimension["evidence"] = [];
  const missing: string[] = [];
  let shown = 0;
  let asked = 0;
  for (const need of r.skills.filter((s) => s.dimension === key)) {
    const skill = SKILLS.find((s) => s.name === need.name)!;
    const pattern = skill.shown ?? skill.asked;
    const weight = need.preferred ? 0.5 : 1;
    asked += weight;
    const fact = facts.find((f) => pattern.test(f.detail)) ?? facts.find((f) => pattern.test(f.title));
    if (fact) {
      shown += weight;
      evidence.push({ factId: fact.id, factText: factText(fact, pattern), jobQuote: need.quote });
    } else missing.push(need.preferred ? `${need.name} (preferred)` : need.name);
  }
  const gaps: string[] = [];
  if (!asked) gaps.push("No skills of this kind were recognised in the posting.");
  // At most 8 names fit the stored length of one gap.
  for (let i = 0; i < missing.length; i += 8) gaps.push(`Asked for, but in none of your confirmed facts: ${missing.slice(i, i + 8).join(", ")}.`);
  if (key === "leadership") {
    for (const l of r.languages) if (l.preferred) gaps.push(`${l.anyOf.join(" or ")} is preferred.`);
  }
  return { key, score: evidence.length ? Math.round((100 * shown) / asked) : null, evidence: evidence.slice(0, 12), gaps };
}

/** Each related job or internship is worth 50 points, each related project or leadership role 30, up to 100. */
function experienceDimension(r: Requirements, job: JobFacts, facts: FactInput[]): FitDimension {
  const fields = fieldsOf(job.title ?? "");
  const asked = r.skills.filter((s) => s.dimension === "analytical");
  const evidence: FitDimension["evidence"] = [];
  let points = 0;
  for (const fact of facts) {
    if (!["experience", "project", "leadership"].includes(fact.kind)) continue;
    const sameField = fieldsOf(recordText(fact)).some((f) => fields.includes(f));
    const skill = asked.find((s) => {
      const known = SKILLS.find((k) => k.name === s.name)!;
      return (known.shown ?? known.asked).test(fact.detail);
    });
    if (!sameField && !skill) continue;
    points += fact.kind === "experience" ? 50 : 30;
    const known = skill && SKILLS.find((k) => k.name === skill.name)!;
    evidence.push({ factId: fact.id, factText: factText(fact, sameField ? undefined : (known!.shown ?? known!.asked)), jobQuote: sameField ? job.title! : skill!.quote });
  }
  const gaps: string[] = [];
  if (!evidence.length) gaps.push("No confirmed job, project or leadership role is clearly related to this one.");
  else if (!facts.some((f) => f.kind === "experience" && evidence.some((e) => e.factId === f.id))) gaps.push("The related facts are projects or leadership roles, not jobs or internships.");
  if (r.minYears && r.minYears.years > 0) gaps.push(`It asks for ${r.minYears.years} ${r.minYears.years === 1 ? "year" : "years"} of experience${r.minYears.preferred ? " (preferred)" : ""}. Your years are not counted here.`);
  return { key: "experience", score: evidence.length ? Math.min(100, points) : null, evidence: evidence.slice(0, 12), gaps };
}

const LEVEL_WORDS = new Set("junior senior intern internship graduate trainee entry level associate assistant staff role programme program officer executive and or of in the".split(" "));
/** Words that carry the meaning of a role, cut to a stem so "consultant" meets "consulting". */
const roleWords = (s: string) => normalise(s).split(" ").filter((w) => w && !LEVEL_WORDS.has(w)).map((w) => (w.length > 6 ? w.slice(0, 6) : w));

const INDUSTRIES: [RegExp, RegExp][] = [
  [/\b(fmcg|cpg|consumer goods|consumer products)\b/i, /\b(fmcg|cpg|consumer (packaged )?goods|consumer products|fast[- ]moving)\b/i],
  [/\b(tech|technology|software|saas)\b/i, /\b(technology|tech|software|saas|e-?commerce|digital platform)\b/i],
  [/\bconsult/i, /\bconsult(ing|ancy|ants?)\b|\badvisory\b/i],
  [/\b(finance|financial services|banking|fintech)\b/i, /\b(financial services|bank(ing)?|fintech|insurance|investment)\b/i],
  [/\b(energy|oil|gas|mining)\b/i, /\b(energy|oil and gas|mining|renewables?)\b/i],
  [/\bhealth/i, /\b(healthcare|health care|hospitals?|pharma\w*)\b/i],
];
function findIndustry(target: string, text: string): number {
  const alias = INDUSTRIES.find(([mine]) => mine.test(target));
  if (alias) return text.search(alias[1]);
  const wanted = target.trim().toLowerCase();
  const at = wanted.length < 3 ? -1 : text.toLowerCase().indexOf(wanted);
  return at !== -1 && !/\p{L}/u.test(text[at - 1] ?? " ") && !/\p{L}/u.test(text[at + wanted.length] ?? " ") ? at : -1;
}

/** Target role: 100 when the title names it, 70 when it is the same kind of work, 0 when it is clearly another kind. A matching industry adds to the mean. */
function careerDimension(job: JobFacts, person: Applicant): FitDimension {
  const evidence: FitDimension["evidence"] = [];
  const gaps: string[] = [];
  const parts: [score: number, weight: number][] = [];
  if (!person.targetRoles.length && !person.targetIndustries.length) gaps.push("You have not set target roles or industries.");
  if (person.targetRoles.length) {
    if (!job.title) gaps.push("The posting gives no job title to compare with your target roles.");
    else {
      const title = new Set(roleWords(job.title));
      const fields = fieldsOf(job.title);
      const named = person.targetRoles.find((t) => roleWords(t).length > 0 && roleWords(t).every((w) => title.has(w)));
      const alike = named ?? person.targetRoles.find((t) => fieldsOf(t).some((f) => fields.includes(f)));
      const allOther = fields.length > 0 && person.targetRoles.every((t) => fieldsOf(t).length > 0);
      if (alike) {
        parts.push([named ? 100 : 70, 70]);
        evidence.push({ factId: null, factText: `Target role: ${alike}`.slice(0, 400), jobQuote: job.title });
      } else {
        gaps.push("The job title does not match any of your target roles.");
        if (allOther) {
          parts.push([0, 70]);
          evidence.push({ factId: null, factText: `Target roles: ${person.targetRoles.join(", ")}`.slice(0, 400), jobQuote: job.title });
        }
      }
    }
  }
  const text = `${job.company ?? ""}\n${job.description}`;
  const industry = person.targetIndustries.map((t) => ({ t, at: findIndustry(t, text) })).find((x) => x.at !== -1);
  if (industry) {
    parts.push([100, 30]);
    const start = text.lastIndexOf("\n", industry.at) + 1;
    const end = text.indexOf("\n", industry.at);
    const line = text.slice(start, end === -1 ? undefined : end);
    evidence.push({ factId: null, factText: `Target industry: ${industry.t}`.slice(0, 400), jobQuote: windowAround(line, industry.at - start, 200) });
  } else if (person.targetIndustries.length) gaps.push("The posting does not name any of your target industries.");
  const weight = parts.reduce((n, [, w]) => n + w, 0);
  return { key: "career", score: weight ? Math.round(parts.reduce((n, [s, w]) => n + s * w, 0) / weight) : null, evidence, gaps };
}

/** 100 for a target city or country, 50 for the same country but another city, 0 for somewhere else. */
function logisticsDimension(job: JobFacts, person: Applicant): FitDimension {
  const none = (gap: string): FitDimension => ({ key: "logistics", score: null, evidence: [], gaps: [gap] });
  if (!person.targetLocations.length) return none("You have not set target locations.");
  if (!job.location) return none("The posting does not state a location.");
  const place = ` ${normalise(job.location)} `;
  const countries = countriesIn(job.location);
  const isCountry = (t: string) => countriesIn(t).some((c) => normalise(c) === normalise(t));
  const target =
    person.targetLocations.find((t) => normalise(t) && place.includes(` ${normalise(t)} `)) ?? person.targetLocations.find((t) => isCountry(t) && countriesIn(t).some((c) => countries.includes(c)));
  if (target) return { key: "logistics", score: 100, evidence: [{ factId: null, factText: `Target location: ${target}`.slice(0, 400), jobQuote: job.location }], gaps: [] };
  const near = person.targetLocations.find((t) => countriesIn(t).some((c) => countries.includes(c)));
  const known = countries.length > 0 && person.targetLocations.every((t) => countriesIn(t).length > 0);
  if (!near && !known) return none("The stated location could not be compared with your target locations.");
  return {
    key: "logistics",
    score: near ? 50 : 0,
    evidence: [{ factId: null, factText: `Target locations: ${person.targetLocations.join(", ")}`.slice(0, 400), jobQuote: job.location }],
    gaps: [near ? "Same country as one of your target locations, but another place." : "Not in any of your target locations."],
  };
}

export const SCORING_RULE =
  "Skills score by the share of what is asked that your confirmed facts show, experience by how many related jobs and projects you have, and the rest by your stated targets. A part without evidence is left out of the total, not counted as zero.";

/** The whole check without AI. The same job, person and day always give the same answer. */
export function assess(job: JobFacts, person: Applicant, today: string): Assessment {
  const r = findRequirements(job.description);
  const dimensions = [
    skillDimension("analytical", r, person.facts),
    experienceDimension(r, job, person.facts),
    skillDimension("leadership", r, person.facts),
    careerDimension(job, person),
    logisticsDimension(job, person),
  ];
  return { ...overallFit(dimensions), dimensions, gates: checkGates(r, job, person, today), requirements: toStored(r) };
}

/** Puts dimensions from AI in the usual order. One it left out, or gave twice, is treated as no evidence. */
export function completeDimensions(given: FitDimension[]): FitDimension[] {
  return DIMENSION_ORDER.map((key) => given.find((d) => d.key === key) ?? { key, score: null, evidence: [], gaps: [] });
}
