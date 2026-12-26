import { daysBetween, formatDate, relativeDay } from "@/lib/dates";
import type { FitGate } from "@/lib/domain/fit";
import { LANGUAGE_LEVELS, type Language, type WorkAuthorization } from "@/lib/domain/profile";
import type { FactInput } from "@/lib/ai/types";
import { countriesNamed, countryName } from "./places";
import { DEGREE_LABELS, DEGREES, deadlineQuote, degreesIn, gradeIn, languageName, OTHER_SCALE, type Requirements } from "./requirements";

export type Applicant = {
  targetRoles: string[];
  targetLocations: string[];
  targetIndustries: string[];
  graduationMonth: string | null;
  languages: Language[];
  workAuthorizations: WorkAuthorization[];
  facts: FactInput[];
};
export type JobFacts = { title: string | null; company: string | null; location: string | null; employmentType: string | null; deadline: string | null; description: string };

export const GATE_LABELS: Record<FitGate["key"], string> = {
  work_authorization: "Right to work",
  sponsorship: "Sponsorship",
  language: "Language",
  graduation: "Graduation date",
  degree: "Degree",
  experience: "Years of experience",
  deadline: "Deadline",
};

const both = new Intl.ListFormat("en-GB", { type: "conjunction" });
const either = new Intl.ListFormat("en-GB", { type: "disjunction" });
const silent = (key: FitGate["key"], what: string): FitGate => ({ key, verdict: "unverified", reason: `The posting does not mention ${what}. Check with the employer.`, jobQuote: "" });

const DECLARED: Record<WorkAuthorization["status"], string> = {
  citizen_or_pr: "are a citizen or permanent resident",
  permit_held: "hold a work permit",
  needs_sponsorship: "need sponsorship",
};

/**
 * What the person declared for the countries this requirement is about, and whether that is enough in all of
 * them, in none, or only in some. The app never fills this in for them, and "some" is never a pass.
 */
function declaredFor(quote: string, job: JobFacts, person: Applicant, enough: (status: WorkAuthorization["status"]) => boolean) {
  const names = person.workAuthorizations.map((w) => w.country);
  const inQuote = countriesNamed(quote, names);
  const countries = inQuote.length ? inQuote : countriesNamed(job.location ?? "", names);
  const rows = countries.map((country) => ({ country, status: person.workAuthorizations.find((w) => countryName(w.country) === country)?.status }));
  const known = rows.filter((r) => r.status);
  const good = known.filter((r) => enough(r.status!)).length;
  const met = known.length === 0 ? "unknown" : good === rows.length ? "all" : good === 0 && known.length === rows.length ? "none" : "some";
  const mixed = `You declared that you ${both.format(known.map((r) => `${DECLARED[r.status!]} in ${r.country}`))}${known.length < rows.length ? `, and nothing for ${both.format(rows.filter((r) => !r.status).map((r) => r.country))}` : ""}. Ask which country this job counts in.`;
  return { countries, met, mixed, status: known[0]?.status } as const;
}

function workAuthorization(r: Requirements, job: JobFacts, person: Applicant): FitGate {
  const key = "work_authorization";
  const need = r.workAuthorization;
  if (!need) return silent(key, "who may work in this role");
  const jobQuote = need.quote;
  const anyRight = need.rule === "right_to_work";
  const { countries, met, mixed, status } = declaredFor(need.quote, job, person, (s) => (anyRight ? s !== "needs_sponsorship" : s === "citizen_or_pr"));
  if (!countries.length) return { key, verdict: "unverified", reason: "The posting limits who can apply but does not name the country. Check with the employer.", jobQuote };
  const where = both.format(countries);
  if (met === "unknown") return { key, verdict: "unverified", reason: `You have not said whether you may work in ${where}. Add it to your profile to check this.`, jobQuote };
  if (met === "some") return { key, verdict: "flag", reason: mixed, jobQuote };
  if (met === "all") {
    if (anyRight) return { key, verdict: "pass", reason: `You declared that you may work in ${where}.`, jobQuote };
    if (need.rule === "citizens_or_pr") return { key, verdict: "pass", reason: `You declared that you are a citizen or permanent resident of ${where}.`, jobQuote };
    return { key, verdict: "flag", reason: `The posting names citizens. Your profile says citizen or permanent resident of ${where}, so check that you are a citizen.`, jobQuote };
  }
  if (anyRight) {
    if (r.sponsorship?.offered) return { key, verdict: "flag", reason: `You need sponsorship in ${where}, and the posting also mentions sponsorship. Ask which applies.`, jobQuote };
    return { key, verdict: need.preferred ? "flag" : "fail", reason: `You declared that you need sponsorship in ${where}.`, jobQuote };
  }
  const held = countries.length === 1 ? `You declared that you ${DECLARED[status!]} in ${where}, not` : `You have not declared for ${where}`;
  return { key, verdict: need.preferred ? "flag" : "fail", reason: `${held} that you are a citizen or permanent resident.`, jobQuote };
}

function sponsorship(r: Requirements, job: JobFacts, person: Applicant): FitGate {
  const key = "sponsorship";
  if (!r.sponsorship) return silent(key, "sponsorship");
  const { quote: jobQuote, offered } = r.sponsorship;
  if (offered) return { key, verdict: "pass", reason: "The posting says sponsorship is possible.", jobQuote };
  if (offered === null) return { key, verdict: "flag", reason: "The posting mentions sponsorship but does not say whether it is offered. Ask the employer.", jobQuote };
  const { countries, met, mixed } = declaredFor(jobQuote, job, person, (s) => s !== "needs_sponsorship");
  const where = countries.length ? both.format(countries) : "this country";
  if (met === "unknown") return { key, verdict: "unverified", reason: `The posting offers no sponsorship, and you have not said whether you need it in ${where}. Add it to your profile.`, jobQuote };
  if (met === "some") return { key, verdict: "flag", reason: `The posting offers no sponsorship. ${mixed}`, jobQuote };
  return met === "none"
    ? { key, verdict: "fail", reason: `The posting offers no sponsorship, and you declared that you need it in ${where}.`, jobQuote }
    : { key, verdict: "pass", reason: `The posting offers no sponsorship, and you declared that you do not need it in ${where}.`, jobQuote };
}

const rank = (level: Language["level"]) => LANGUAGE_LEVELS.indexOf(level);
const WORST = ["fail", "flag", "unverified", "pass"] as const;

function language(r: Requirements, person: Applicant): FitGate {
  const key = "language";
  if (!r.languages.length) return silent(key, "a language requirement");
  const mine = new Map(person.languages.map((l) => [languageName(l.name), l]));
  const results = r.languages.map((need): FitGate => {
    const names = either.format(need.anyOf);
    const jobQuote = need.quote;
    const spoken = need.anyOf.flatMap((n) => mine.get(n) ?? []).sort((a, b) => rank(b.level) - rank(a.level))[0];
    if (need.preferred) {
      return { key, verdict: "pass", reason: spoken ? `You listed ${spoken.name}, which is preferred.` : `${names} is preferred, not required. You have not listed it.`, jobQuote };
    }
    if (!mine.size) return { key, verdict: "unverified", reason: `The posting asks for ${names}. You have not listed your languages yet.`, jobQuote };
    if (!spoken) return { key, verdict: "fail", reason: `The posting asks for ${names}, which is not among the languages you listed.`, jobQuote };
    if (rank(spoken.level) < rank(need.level)) return { key, verdict: "flag", reason: `You listed ${spoken.name} as ${spoken.level}. The posting seems to ask for more.`, jobQuote };
    return { key, verdict: "pass", reason: `You listed ${spoken.name} (${spoken.level}).`, jobQuote };
  });
  const worst = results.toSorted((a, b) => WORST.indexOf(a.verdict) - WORST.indexOf(b.verdict))[0]!;
  const alike = results.filter((x) => x.verdict === worst.verdict);
  const reason = [...new Set(alike.map((x) => x.reason))].join(" ");
  return { ...worst, reason: reason.length <= 400 ? reason : worst.reason };
}

const monthsBetween = (from: string, to: string) => (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5, 7)) - Number(from.slice(5, 7));
const month = (m: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${m}-01T00:00:00Z`));

function graduation(r: Requirements, person: Applicant, today: string): FitGate {
  const key = "graduation";
  const need = r.graduation;
  if (!need) return silent(key, "a graduation date");
  const jobQuote = need.quote;
  const mine = person.graduationMonth;
  if (!mine) return { key, verdict: "unverified", reason: "You have not given your graduation month. Add it to your profile to check this.", jobQuote };
  if (need.from || need.to) {
    const inside = (!need.from || mine >= need.from) && (!need.to || mine <= need.to);
    if (inside) return { key, verdict: "pass", reason: `Your graduation in ${month(mine)} is inside the stated window.`, jobQuote };
    return { key, verdict: need.preferred ? "flag" : "fail", reason: `Your graduation in ${month(mine)} is outside the stated window.`, jobQuote };
  }
  // Positive when graduation is still ahead.
  const ahead = monthsBetween(today, mine);
  const clear = { new_graduate: ahead <= 0 && ahead >= -12, final_year: ahead >= 0 && ahead <= 12, penultimate_year: ahead > 12 && ahead <= 24 }[need.status!];
  if (clear) return { key, verdict: "pass", reason: `Your graduation in ${month(mine)} fits this wording.`, jobQuote };
  return { key, verdict: "flag", reason: `The posting gives no exact dates. Check that graduating in ${month(mine)} fits.`, jobQuote };
}

function degree(r: Requirements, person: Applicant, today: string): FitGate {
  const key = "degree";
  const need = r.degree;
  const grade = r.grade;
  if (!need && !grade) return silent(key, "a degree");
  const education = person.facts.filter((f) => f.kind === "education");
  const results: Pick<FitGate, "verdict" | "reason" | "jobQuote">[] = [];
  if (need) {
    const jobQuote = need.quote;
    const label = DEGREE_LABELS[need.level];
    const held = education
      .flatMap((f) => degreesIn(f.title).slice(0, 1).map((level) => ({ f, level })))
      .sort((a, b) => DEGREES.indexOf(b.level) - DEGREES.indexOf(a.level))[0];
    const meets = held && DEGREES.indexOf(held.level) >= DEGREES.indexOf(need.level);
    if (meets) {
      const unfinished = /expected|in progress|present|current|ongoing|sekarang/i.test(`${held.f.endDate} ${held.f.detail}`) || (person.graduationMonth ?? "") > today.slice(0, 7);
      const asks = /\b(completed?|graduated|lulus(an)?|hold|holds|holder)\b/i.test(need.quote);
      results.push(
        unfinished && asks && !need.preferred
          ? { verdict: "flag", reason: `The posting asks for ${label} and yours is not finished yet. Check that this is accepted.`, jobQuote }
          : { verdict: "pass", reason: `Your facts include ${held.f.title}${unfinished ? ", still in progress" : ""}.`, jobQuote },
      );
    } else if (need.preferred) results.push({ verdict: "pass", reason: `${label[0]!.toUpperCase()}${label.slice(1)} is preferred, not required.`, jobQuote });
    else if (!held) results.push({ verdict: "unverified", reason: `The posting asks for ${label}. None of your confirmed facts names a degree level.`, jobQuote });
    else results.push({ verdict: "fail", reason: `The posting asks for ${label}. The highest in your confirmed facts is ${DEGREE_LABELS[held.level]}.`, jobQuote });
  }
  if (grade && !grade.preferred) {
    const texts = education.map((f) => `${f.title}. ${f.detail}`);
    const mine = texts.flatMap((t) => (OTHER_SCALE.test(t) ? [] : (gradeIn(t) ?? [])));
    if (!mine.length && texts.some((t) => gradeIn(t) !== null))
      results.push({ verdict: "flag", reason: `It asks for a grade of ${grade.minimum} or more. Yours is on another scale, so compare them yourself.`, jobQuote: grade.quote });
    else if (!mine.length) results.push({ verdict: "flag", reason: `It asks for a grade of ${grade.minimum} or more, and your confirmed facts do not give yours.`, jobQuote: grade.quote });
    else if (Math.max(...mine) < grade.minimum) results.push({ verdict: "fail", reason: `It asks for a grade of ${grade.minimum} or more. Your facts say ${Math.max(...mine)}.`, jobQuote: grade.quote });
    else results.push({ verdict: "pass", reason: `Your grade of ${Math.max(...mine)} meets the minimum of ${grade.minimum}.`, jobQuote: grade.quote });
  } else if (grade && !need) results.push({ verdict: "pass", reason: `A grade of ${grade.minimum} is preferred, not required.`, jobQuote: grade.quote });
  const verdict = WORST.find((v) => results.some((x) => x.verdict === v))!;
  return { key, verdict, reason: results.map((x) => x.reason).join(" "), jobQuote: results.find((x) => x.verdict === verdict)!.jobQuote };
}

function experience(r: Requirements): FitGate {
  const key = "experience";
  const need = r.minYears;
  if (need && need.years > 2 && !need.preferred)
    return { key, verdict: "flag", reason: `It asks for ${need.years} years or more, which is a lot for a student or new graduate.`, jobQuote: need.quote };
  if (r.notNewGraduates) return { key, verdict: "flag", reason: "The posting says it is not for new graduates.", jobQuote: r.notNewGraduates };
  if (r.newGraduates) return { key, verdict: "pass", reason: "The posting is open to people starting out.", jobQuote: r.newGraduates };
  if (!need) return silent(key, "years of experience");
  if (need.preferred) return { key, verdict: "pass", reason: "Years of experience are preferred, not required.", jobQuote: need.quote };
  const amount = need.years === 0 ? "no minimum" : `${need.years} ${need.years === 1 ? "year" : "years"}`;
  return { key, verdict: "pass", reason: `The stated minimum is ${amount}, which is within reach of an entry-level applicant. Check that your own experience covers it.`, jobQuote: need.quote };
}

/** Worked out again every time it is shown, because it changes with the calendar. */
export function deadlineGate(job: Pick<JobFacts, "deadline" | "description">, today: string): FitGate {
  const key = "deadline";
  if (!job.deadline) return { key, verdict: "unverified", reason: "No deadline is stated. Check the posting and apply early.", jobQuote: "" };
  const jobQuote = deadlineQuote(job.description, job.deadline);
  const left = daysBetween(today, job.deadline);
  if (left < 0) return { key, verdict: "fail", reason: `Applications closed on ${formatDate(job.deadline)}.`, jobQuote };
  return { key, verdict: "pass", reason: `Applications close on ${formatDate(job.deadline)}, ${relativeDay(job.deadline, today)}.`, jobQuote };
}

export function checkGates(r: Requirements, job: JobFacts, person: Applicant, today: string): FitGate[] {
  return [workAuthorization(r, job, person), sponsorship(r, job, person), language(r, person), graduation(r, person, today), degree(r, person, today), experience(r), deadlineGate(job, today)];
}
