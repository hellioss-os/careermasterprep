import type { FactInput } from "@/lib/ai/types";
import type { CvContent } from "@/lib/domain/cv";
import { blankContent, cleanLine } from "./content";
import { headingOf } from "./facts-from-text";
import { claimsStatus } from "./status-claims";
import { plainText } from "./text";
import { checkTruth, type TruthJob } from "./truth";

/*
 * The top of a CV the person uploaded: how to reach them, and their opening summary. A file can also hold a referee,
 * a parent or the person a letter is addressed to, so only details that are clearly the person's own are taken.
 * When in doubt it takes nothing, and the CV starts with the email address of the account.
 */
export type Header = { contactLine: string; summary: string };
export type Person = { email: string; fullName: string };

const SUMMARY_HEADING = /^\W*(professional |career )?(summary|profile|about( me)?|ringkasan|profil|tentang( saya)?)\W*$/i;
const CONTACT_HEADING = /^\W*(contact( information| details)?|personal (information|details)|kontak|data pribadi|informasi pribadi)\W*$/i;
/** From here on the text speaks to, or about, someone else. */
const SOMEONE_ELSE = /^(dear|to:|attn|kepada|yth|hiring manager)\b|\b(mr|mrs|ms|dr|prof|bapak|ibu|pak|bu)\b\.? \p{Lu}/iu;
/** Numbers and dates that do not belong on a CV, or that are another person's. */
const PRIVATE = /\b(nik|ktp|passport|paspor|lahir|birth|born|dob|age|usia|religion|agama|status|parents?|orang tua|ayah|ibu|wali|father|mother|guardian|emergency|darurat|referee|reference|referensi)\b/i;
const LABEL = /^(e-?mail|phone|tel(ephone)?|mobile|cell|hp|no\.? ?hp|handphone|telepon|whatsapp|wa|linkedin|website|address|alamat|domisili)(\s*:\s*|\.\s+)/i;
const EMAIL = /^[^\s@]{1,64}@[^\s@.]+(\.[^\s@.]+)+$/;
const LINK = /^(https?:\/\/)?([a-z\d-]+\.)+[a-z]{2,}(\/[^\s|]*)?$/i;
const NOT_A_PLACE = /^(portfolio|website|linkedin|github|cv|resume|email|phone)$/i;
const isPhone = (s: string) => /^\+?[\d\s().-]{8,20}$/.test(s) && /^\d{8,15}$/.test(s.replace(/\D/g, ""));
const isPlace = (s: string) => s.length <= 40 && !NOT_A_PLACE.test(s) && /^\p{Lu}[\p{L}.'-]*(?:,? (?:(?:&|and|dan) )?\p{Lu}[\p{L}.'-]*){0,3}$/u.test(s);

const MAX_LINKS = 3;
/** As many as a saved summary may name. */
const MAX_FACTS = 12;
const MAX_SUMMARY = 800;
const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}]+/gu, " ").trim();

type Part = { kind: "email" | "phone" | "link" | "place"; text: string };
function partsOf(line: string): Part[] {
  return line.split(/\s*[|•·;\t]\s*|\s{3,}/).flatMap((raw): Part[] => {
    const text = raw.trim().replace(LABEL, "").trim();
    if (EMAIL.test(text)) return [{ kind: "email", text }];
    if (isPhone(text)) return [{ kind: "phone", text }];
    if (LINK.test(text)) return [{ kind: "link", text }];
    return isPlace(text) ? [{ kind: "place", text }] : [];
  });
}

export function readHeader(text: string, person: Person): Header {
  const name = letters(person.fullName);
  const contact: { at: number; parts: Part[] }[] = [];
  const prose: { at: number; text: string }[] = [];
  let zone: "top" | "contact" | "summary" | "other" = "top";
  let nameAt: number | null = null;
  let addressedTo: number | null = null;
  const lines = text.slice(0, 20_000).split("\n", 120).map((l) => l.trim()).filter(Boolean).slice(0, 60);
  for (const [at, line] of lines.entries()) {
    if (line.length > 600) continue;
    if (name && nameAt === null && letters(line) === name) {
      nameAt = at;
      zone = "top";
      continue;
    }
    const heading = headingOf(line);
    if (heading) break;
    if (heading === null || SUMMARY_HEADING.test(line)) {
      zone = SUMMARY_HEADING.test(line) ? "summary" : CONTACT_HEADING.test(line) ? "contact" : "other";
      continue;
    }
    if (zone === "other") continue;
    if (addressedTo === null && line.length <= 200 && SOMEONE_ELSE.test(line)) addressedTo = at;
    if (zone === "summary" || line.length > 60) prose.push({ at, text: line });
    else if (prose.length && prose.at(-1)!.at === at - 1) prose.push({ at, text: line });
    if (zone !== "summary" && line.length <= 200 && !PRIVATE.test(line)) contact.push({ at, parts: partsOf(line) });
  }

  const emailOf = (c: { parts: Part[] }) => c.parts.find((p) => p.kind === "email")?.text;
  const before = contact.filter((c) => addressedTo === null || c.at < addressedTo);
  const own =
    before.find((c) => emailOf(c)?.toLowerCase() === person.email.toLowerCase()) ??
    // Another address counts only right under the person's own name.
    before.find((c) => nameAt !== null && c.at > nameAt && c.at <= nameAt + 3 && emailOf(c));
  if (!own) return { contactLine: "", summary: "" };

  const email = emailOf(own)!;
  const others = before.filter((c) => c !== own && (!emailOf(c) || emailOf(c) === email)).flatMap((c) => c.parts.filter((p) => p.kind === "phone" || p.kind === "link"));
  const chosen: Part[] = [];
  for (const p of [...own.parts, ...others]) {
    const have = chosen.filter((c) => c.kind === p.kind).length;
    if (have < (p.kind === "link" ? MAX_LINKS : 1) && !chosen.some((c) => c.text === p.text)) chosen.push(p);
  }
  const isContact = new Set(contact.filter((c) => c.parts.some((p) => p.kind !== "place")).map((c) => c.at));
  const summary = addressedTo === null ? cleanLine(prose.filter((p) => !isContact.has(p.at)).map((p) => p.text).join(" ")) : "";
  return { contactLine: chosen.map((p) => p.text).join(" | "), summary: summary.length >= 60 && summary.length <= MAX_SUMMARY ? summary : "" };
}

/** What a new CV starts with: the person's latest CV first, then the top of the CV they uploaded. */
export function startingHeader({ person, previous, uploaded, facts, job, today }: { person: Person; previous: CvContent | null; uploaded: string | null; facts: FactInput[]; job?: TruthJob; today: string }): { contactLine: string; summary: CvContent["summary"]; leftOut: string[] } {
  const read = uploaded ? readHeader(uploaded, person) : { contactLine: "", summary: "" };
  const own = previous && previous.contactLine.trim() !== person.email ? previous.contactLine.trim() : "";
  const contactLine = own || read.contactLine || person.email;
  const written = previous?.summary;
  if (written?.text.trim()) {
    // They wrote or checked this one themselves, so only the check for facts applies.
    const holds = !checkTruth({ content: { ...blankContent("", ""), summary: written }, facts, job, today }).length;
    return holds ? { contactLine, summary: written, leftOut: [] } : { contactLine, summary: { text: "", factIds: [] }, leftOut: [plainText(written.text)] };
  }
  return { contactLine, ...supportedSummary(read.summary, facts, job, today) };
}

/** Not after "M.A." or "Dr.", and not inside "3.82". */
const sentences = (s: string) => s.split(/(?<=[a-z\d)%][.!?])\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);

const STOP = new Set("the and for with from that this into over under their your our was were are has have had who which while also both its his her than then them they using use used through across including dan yang untuk dengan dari pada dalam serta sebagai adalah".split(" "));
const stems = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []).filter((w) => !STOP.has(w)).map((w) => w.slice(0, 5)));
/** How much of a sentence its facts must say in the same words. The rest may be words that only join them. */
const SAID_BY_FACTS = 0.7;
/** "Three years of leadership" adds up several facts, and nothing here can check the sum. */
const DURATION = /\b(\d+\+?|one|two|three|four|five|six|seven|eight|nine|ten|several|many|a|satu|dua|tiga|empat|lima)[ -](years?|decades?|tahun)\b/i;

/**
 * The sentences of a summary that the confirmed facts support, each linked to the facts it needs. A sentence that is
 * in doubt is left out whole, so the words that stay are the person's own.
 */
export function supportedSummary(summary: string, facts: FactInput[], job: TruthJob | undefined, today: string): { summary: CvContent["summary"]; leftOut: string[] } {
  const factStems = new Map(facts.map((f) => [f, stems(`${f.title} ${f.organization} ${f.detail}`)]));
  const holds = (text: string, linked: FactInput[]) => {
    const content = { ...blankContent("", ""), summary: { text, factIds: linked.map((f) => f.id) } };
    return checkTruth({ content, facts, job, today }).length === 0;
  };
  const covered = (own: Set<string>, linked: FactInput[]) => own.size > 0 && [...own].filter((w) => linked.some((f) => factStems.get(f)!.has(w))).length / own.size >= SAID_BY_FACTS;
  const kept: string[] = [];
  const leftOut: string[] = [];
  let linked: FactInput[] = [];
  for (const sentence of sentences(summary)) {
    const own = stems(sentence);
    const near = facts
      .map((f) => ({ f, n: [...factStems.get(f)!].filter((w) => own.has(w)).length }))
      .filter((x) => x.n > 0 && !linked.includes(x.f))
      .sort((a, b) => b.n - a.n)
      .map((x) => x.f);
    const text = [...kept, sentence].join(" ");
    const supports = (list: FactInput[]) => list.length > 0 && list.length <= MAX_FACTS && covered(own, list) && holds(text, list);
    const doubtful = claimsStatus(sentence) || DURATION.test(sentence);
    let next = linked;
    if (!doubtful) for (const f of near) if (!supports(next) && next.length < MAX_FACTS) next = [...next, f];
    if (doubtful || !supports(next)) {
      leftOut.push(sentence);
      continue;
    }
    // Drop what it does not need, so each link means something.
    for (const f of next.filter((f) => !linked.includes(f))) {
      const without = next.filter((x) => x !== f);
      if (supports(without)) next = without;
    }
    kept.push(sentence);
    linked = next;
  }
  return { summary: { text: kept.join(" "), factIds: kept.length ? linked.map((f) => f.id) : [] }, leftOut };
}
