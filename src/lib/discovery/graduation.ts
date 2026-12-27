import type { GraduationFit, TextKind } from "@/lib/domain/discovery";
import type { StoredRequirements } from "./types";

/* Whether a vacancy is meant for people who graduate when this person does. */

type Asked = { title: string; textKind?: TextKind; requirements: Pick<StoredRequirements, "graduation"> | null };

/** The months a vacancy gives. Null when it gives none, or only as a wish. */
export function graduationWindow(requirements: Asked["requirements"]): { from: string | null; to: string | null; quote: string } | null {
  const g = requirements?.graduation;
  if (!g || g.text.endsWith("(preferred)")) return null;
  const from = /\bfrom (\d{4}-\d{2})/.exec(g.text)?.[1] ?? null;
  const to = /\buntil (\d{4}-\d{2})/.exec(g.text)?.[1] ?? null;
  return from || to ? { from, to, quote: g.quote } : null;
}

/** "Associate (2027 Graduates)". A "2027 Graduate Programme" gives the year it starts and not the year of the degree. */
function windowOfTitle(title: string) {
  const year = /\b(20\d{2}) graduates\b|\bclass of (20\d{2})\b/i.exec(title);
  const y = year?.[1] ?? year?.[2];
  return y ? { from: `${y}-01`, to: `${y}-12`, quote: title } : null;
}

const months = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7));

/** An excerpt can show that a vacancy fits. It never shows that it does not, because the rest is not known. */
export function graduationFit(p: Asked, graduationMonth: string | null, today: string): GraduationFit {
  const fit = judge(p, graduationMonth, today);
  return p.textKind === "snippet" && fit.verdict === "does_not_fit" ? { ...fit, verdict: "not_stated" } : fit;
}

function judge(p: Asked, mine: string | null, today: string): GraduationFit {
  const window = graduationWindow(p.requirements) ?? windowOfTitle(p.title);
  if (window) {
    if (!mine) return { verdict: "not_stated", quote: window.quote };
    return { verdict: (window.from && mine < window.from) || (window.to && mine > window.to) ? "does_not_fit" : "fits", quote: window.quote };
  }
  const asked = p.requirements?.graduation;
  if (!asked) return { verdict: "not_stated", quote: null };
  const { text, quote } = asked;
  if (!mine) return { verdict: "not_stated", quote };
  const wish = text.endsWith("(preferred)");
  /** Positive when graduation is still to come. */
  const ahead = months(mine) - months(today);
  const [least, most, tooFew, tooMany] = /^penultimate/.test(text) ? [12, 24, 8, 30] : /^final/.test(text) ? [0, 12, -Infinity, 16] : [-12, 6, -Infinity, 16];
  if (ahead >= least! && ahead <= most!) return { verdict: "fits", quote };
  // Many vacancies name several groups in one sentence, so only a clear distance counts.
  const several = [/penultimate/i, /\b(final|last)[- ]year/i, /\bgraduates?\b/i].filter((w) => w.test(quote)).length > 1;
  return { verdict: !wish && !several && (ahead < tooFew! || ahead > tooMany!) ? "does_not_fit" : "not_stated", quote };
}
