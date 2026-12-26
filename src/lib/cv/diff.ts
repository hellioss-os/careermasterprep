import type { CvContent } from "@/lib/domain/cv";
import { splitSkills } from "./skills";
import { plainText } from "./text";
import { isBlankEntry, SKILLS_HEADING } from "./truth";

export type DiffLine = { text: string; where: string };
export type CvDiff = { same: number; leftOut: DiffLine[]; added: DiffLine[]; changed: { before: string; after: string; where: string }[] };
type Item = DiffLine & { id: string; factIds: string[]; key: string };

const keyOf = (s: string) => plainText(s).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\d+#%]+/gu, " ").trim();
const wordsOf = (key: string) => new Set(key.split(" "));
/** Share of words two lines have in common. */
function alike(a: string, b: string): number {
  const x = wordsOf(a);
  const y = wordsOf(b);
  const both = [...x].filter((w) => y.has(w)).length;
  return both / Math.max(x.size, y.size, 1);
}

function itemsOf(c: CvContent): Item[] {
  const items: Item[] = [];
  const add = (id: string, text: string, where: string, factIds: string[]) => {
    const key = keyOf(text);
    if (key) items.push({ id, text: plainText(text).trim(), where, factIds, key });
  };
  add("summary", c.summary.text, "Summary", c.summary.factIds);
  for (const s of c.sections) {
    const skills = SKILLS_HEADING.test(s.title);
    for (const e of s.entries) {
      const name = [e.heading, e.organization].filter((x) => x.trim()).join(", ");
      if (!isBlankEntry(e)) add(e.id, name || e.dates, s.title, e.factIds);
      for (const b of e.bullets) {
        // Skills are compared one by one, because grouping them differently changes nothing.
        if (skills) splitSkills(plainText(b.text)).forEach((skill, i) => add(`${b.id}-${i}`, skill, s.title, b.factIds));
        else add(b.id, b.text, name || s.title, b.factIds);
      }
    }
  }
  return items;
}

/** What changed from one CV to another, line by line and wherever the line stands now. */
export function diffContent(before: CvContent, after: CvContent): CvDiff {
  const old = itemsOf(before);
  const now = itemsOf(after);
  const taken = new Set<Item>();
  const pairs = new Map<Item, Item>();
  const pair = (test: (a: Item, b: Item) => boolean) => {
    for (const b of now) {
      if (pairs.has(b)) continue;
      const a = old.find((o) => !taken.has(o) && test(o, b));
      if (a) {
        taken.add(a);
        pairs.set(b, a);
      }
    }
  };
  pair((a, b) => a.key === b.key && a.where === b.where);
  pair((a, b) => a.key === b.key);
  pair((a, b) => a.id === b.id);
  pair((a, b) => a.factIds.some((f) => b.factIds.includes(f)) && alike(a.key, b.key) >= 0.5);
  const line = ({ text, where }: Item): DiffLine => ({ text, where });
  const changed = [...pairs].filter(([b, a]) => a.key !== b.key).map(([b, a]) => ({ before: a.text, after: b.text, where: b.where }));
  return { same: pairs.size - changed.length, leftOut: old.filter((o) => !taken.has(o)).map(line), added: now.filter((n) => !pairs.has(n)).map(line), changed };
}
