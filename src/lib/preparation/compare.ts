import type { FactInput } from "@/lib/ai/types";
import { printable } from "@/lib/cv/blocks";
import { contentFactIds } from "@/lib/cv/content";
import type { CvContent } from "@/lib/domain/cv";

export type ComparedLine<F> = { id: string; text: string; facts: F[]; /** The words are not found as they are in the linked facts. */ changed: boolean };

const words = (s: string) => ` ${(s.replaceAll("**", "").toLowerCase().match(/[\p{L}\p{M}\d%+]+/gu) ?? []).join(" ")} `;

/** Each sentence of the CV beside the confirmed facts it rests on, and the facts it leaves out. */
export function compareWithFacts<F extends FactInput>(content: CvContent, facts: F[]): { lines: ComparedLine<F>[]; unused: F[] } {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const cv = printable(content);
  const line = (id: string, text: string, factIds: string[]): ComparedLine<F> => {
    const linked = factIds.flatMap((f) => byId.get(f) ?? []);
    const known = linked.map((f) => words(`${f.title} ${f.organization} ${f.detail}`));
    // A list of skills joins the titles of several facts, so each part may come from another one.
    const parts = linked.length > 1 ? text.split(/[,;]/) : [text];
    return { id, text: text.replaceAll("**", ""), facts: linked, changed: !parts.every((p) => known.some((k) => k.includes(words(p)))) };
  };
  const lines = [
    ...(cv.summary.text ? [line("summary", cv.summary.text, cv.summary.factIds)] : []),
    ...cv.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets.map((b) => line(b.id, b.text, b.factIds)))),
  ];
  const used = new Set(contentFactIds(cv));
  return { lines, unused: facts.filter((f) => !used.has(f.id)) };
}
