import type { FactInput } from "@/lib/ai/types";
import { blocksOf, printable } from "@/lib/cv/blocks";
import { contentFactIds, entryFromFact } from "@/lib/cv/content";
import { plainText, type Run } from "@/lib/cv/text";
import type { CvContent } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";

export type ComparedLine<F> = { id: string; text: string; facts: F[]; /** The words are not found as they are in the linked facts. */ changed: boolean };

const words = (s: string) => ` ${(s.replaceAll("**", "").toLowerCase().match(/[\p{L}\p{M}\d%+]+/gu) ?? []).join(" ")} `;

function compareLine<F extends FactInput>(id: string, text: string, factIds: string[], facts: F[]): ComparedLine<F> {
  const linked = factIds.flatMap((id) => facts.find((f) => f.id === id) ?? []);
  const known = linked.map((f) => words(`${f.title} ${f.organization} ${f.detail}`));
  // A list of skills joins the titles of several facts, so each part may come from another one.
  // "Skills:" or "Tools:" in front is the template's label.
  const said = linked.length && linked.every((f) => f.kind === "skill") ? plainText(text).replace(/^[\p{L}\s&/]{1,40}:\s*/u, "") : text;
  const parts = linked.length > 1 ? said.split(/[,;]/) : [said];
  return { id, text: plainText(text), facts: linked, changed: !parts.every((p) => known.some((k) => k.includes(words(p)))) };
}

/** What stands above the first section: the contact line exactly as it is printed, and the summary with its facts. */
export function topOfCv<F extends FactInput>(content: CvContent, facts: F[], template: CvTemplate): { contact: Run[]; summary: ComparedLine<F> | null } {
  const { text, factIds } = content.summary;
  return {
    contact: blocksOf(content, template).find((b) => b.kind === "contact")?.runs ?? [],
    summary: plainText(text).trim() ? compareLine("summary", text, factIds, facts) : null,
  };
}

/** Neighbouring lines that rest on the same facts, so each fact is shown once beside all of them. */
export function groupLines<F extends FactInput>(lines: ComparedLine<F>[]): { facts: F[]; lines: ComparedLine<F>[] }[] {
  const groups: { facts: F[]; lines: ComparedLine<F>[] }[] = [];
  const key = (facts: F[]) => facts.map((f) => f.id).join();
  for (const line of lines) {
    const last = groups.at(-1);
    if (last && key(last.facts) === key(line.facts)) last.lines.push(line);
    else groups.push({ facts: line.facts, lines: [line] });
  }
  return groups;
}

/** Share of the words of a line that another line repeats. */
function kept(line: string, other: string): number {
  const own = new Set(words(line).trim().split(" "));
  const said = new Set(words(other).trim().split(" "));
  return [...own].filter((w) => said.has(w)).length / own.size;
}

/** Lines of the facts this CV uses that are not on it. A line that is there in other words is not missing. */
export function missingLines<F extends FactInput>(content: CvContent, facts: F[], today: string): { fact: F; text: string }[] {
  const used = new Set(contentFactIds(printable(content)));
  const printed = printable(content).sections.flatMap((s) => s.entries.flatMap((e) => [...e.bullets, { text: `${e.heading} ${e.organization}`, factIds: e.factIds }]));
  return facts
    .filter((f) => used.has(f.id) && f.kind !== "skill")
    .flatMap((fact) => {
      // Each line of the CV can stand for one line of the fact, the most alike first.
      const free = printed.filter((b) => b.factIds.includes(fact.id));
      // One line at a time, because an entry holds only so many and the rest would go unmentioned.
      const lines = fact.detail.split(/\n+/).flatMap((detail) => entryFromFact({ ...fact, detail }, today).bullets.map((b) => b.text));
      const pairs = lines.flatMap((line) => free.map((b) => ({ line, b, share: kept(line, b.text) }))).filter((p) => p.share >= 0.5).sort((a, b) => b.share - a.share);
      const [found, taken] = [new Set<string>(), new Set<(typeof free)[number]>()];
      for (const { line, b, share } of pairs) {
        // Two lines may have been joined into one, which then repeats all of both.
        if (found.has(line) || (taken.has(b) && share < 0.9)) continue;
        found.add(line);
        taken.add(b);
      }
      return lines.filter((l) => !found.has(l)).map((text) => ({ fact, text }));
    });
}

/** Each line of the CV below its summary beside the confirmed facts it rests on, and the facts it leaves out. */
export function compareWithFacts<F extends FactInput>(content: CvContent, facts: F[]): { lines: ComparedLine<F>[]; unused: F[] } {
  const cv = printable(content);
  const lines = cv.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets.map((b) => compareLine(b.id, b.text, b.factIds, facts))));
  const used = new Set(contentFactIds(cv));
  return { lines, unused: facts.filter((f) => !used.has(f.id)) };
}
