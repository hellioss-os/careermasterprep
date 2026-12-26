/** Reads amounts out of free text, in English and Indonesian notation. */

export type Amount = {
  /** Every sensible reading, because "1.200" is 1200 in Jakarta and 1.2 in Singapore. */
  readings: number[];
  /** Whether a scale word such as "billion" was given. */
  scaled: boolean;
  percent: boolean;
  index: number;
  raw: string;
};

const SCALES: Record<string, number[]> = {
  thousand: [1e3], ribu: [1e3], rb: [1e3], k: [1e3],
  million: [1e6], millions: [1e6], mio: [1e6], mn: [1e6], juta: [1e6], jt: [1e6],
  // "M" is million in English and miliar (billion) in Indonesian.
  m: [1e6, 1e9],
  billion: [1e9], billions: [1e9], bn: [1e9], b: [1e9], miliar: [1e9], milyar: [1e9],
  trillion: [1e12], triliun: [1e12], tn: [1e12], t: [1e12],
};
const scaleWords = Object.keys(SCALES).sort((a, b) => b.length - a.length).join("|");
const AMOUNT = new RegExp(`(?<=^|[^\\w.,]|\\b(?:rp|idr)\\.?)(\\d[\\d.,]*\\d|\\d)(?:\\s*(%|percent\\b|persen\\b)|[\\s-]*(${scaleWords})\\b)?`, "gi");

function readDigits(text: string): number[] {
  const dots = text.split(".").length - 1;
  const commas = text.split(",").length - 1;
  if (dots && commas) {
    const decimal = text.lastIndexOf(".") > text.lastIndexOf(",") ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    return [Number(text.replaceAll(thousands, "").replace(decimal, "."))];
  }
  if (dots + commas === 0) return [Number(text)];
  const mark = dots ? "." : ",";
  const joined = Number(text.replaceAll(mark, ""));
  if (dots + commas > 1) return [joined];
  const decimal = Number(text.replace(mark, "."));
  const [whole, rest] = text.split(mark) as [string, string];
  return rest.length === 3 && !/^0/.test(whole) ? [joined, decimal] : [decimal];
}

export function parseAmounts(text: string): Amount[] {
  return [...text.matchAll(AMOUNT)].flatMap((m) => {
    const digits = readDigits(m[1]!).filter(Number.isFinite);
    if (digits.length === 0) return [];
    const percent = Boolean(m[2]);
    const scales = m[3] ? SCALES[m[3].toLowerCase()]! : [1];
    const readings = percent ? digits.map((n) => n / 100) : digits.flatMap((n) => scales.map((s) => n * s));
    return [{ readings, scaled: Boolean(m[3]), percent, index: m.index, raw: m[0] }];
  });
}

export type Target = {
  value: number;
  kind: "amount" | "ratio";
  /** For amounts: what a bare "21" means when the exhibits are in Rp billion. */
  bareScale?: number;
  /** Allowed relative error. */
  tolerance?: number;
};

/** The first amount in the text that equals the target, or null. */
export function findTarget(text: string, { value, kind, bareScale = 1, tolerance = 0.03 }: Target): Amount | null {
  const near = (n: number) => Math.abs(n - value) <= Math.abs(value) * tolerance;
  return (
    parseAmounts(text).find((a) => {
      if (kind === "ratio") return !a.scaled && a.readings.some((n) => near(n) || (!a.percent && value < 1 && n > 1 && near(n / 100)));
      return !a.percent && a.readings.some((n) => near(n) || (!a.scaled && near(n * bareScale)));
    }) ?? null
  );
}
