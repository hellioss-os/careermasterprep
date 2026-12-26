import type { CvEdits, FactInput } from "@/lib/ai/types";
import type { CvContent } from "@/lib/domain/cv";
import { cleanLine } from "./content";
import { plainText } from "./text";
import { checkTruth, type TruthJob } from "./truth";

export type Suggestion = { bulletId: string; before: string; after: string; factIds: string[]; reason: string; warnings: string[] };

export const allBullets = (c: CvContent) => c.sections.flatMap((s) => s.entries.flatMap((e) => e.bullets));

export function replaceBullet(c: CvContent, id: string, change: { text: string; factIds: string[] }): CvContent {
  return { ...c, sections: c.sections.map((s) => ({ ...s, entries: s.entries.map((e) => ({ ...e, bullets: e.bullets.map((b) => (b.id === id ? { ...b, ...change } : b)) })) })) };
}

/** Puts each edit through the same check as the person's own words. One that blocks is never offered. */
export function reviewEdits(edits: CvEdits["edits"], input: { content: CvContent; facts: FactInput[]; job: TruthJob | null; today: string }): { suggestions: Suggestion[]; withheld: number } {
  const bullets = new Map(allBullets(input.content).map((b) => [b.id, b]));
  const suggestions: Suggestion[] = [];
  let withheld = 0;
  const seen = new Set<string>();
  for (const edit of edits) {
    const bullet = bullets.get(edit.bulletId);
    const after = cleanLine(plainText(edit.text));
    if (!bullet || !after || after === plainText(bullet.text) || seen.has(edit.bulletId)) continue;
    seen.add(edit.bulletId);
    const factIds = [...new Set(edit.factIds)];
    const issues = checkTruth({ ...input, content: replaceBullet(input.content, bullet.id, { text: after, factIds }) }).filter((i) => i.targetId === bullet.id);
    if (issues.some((i) => i.level === "block")) withheld++;
    else suggestions.push({ bulletId: bullet.id, before: bullet.text, after, factIds, reason: cleanLine(edit.reason), warnings: issues.map((i) => i.message) });
  }
  return { suggestions, withheld };
}
