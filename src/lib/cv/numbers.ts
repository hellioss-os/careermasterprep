/** Finds the numbers a sentence states, in English and Indonesian, in a form that can be compared. */

type Unit = "plain" | "ordinal" | "percent" | "points" | "times" | "vague" | "period" | `money:${string}`;
export type NumberClaim = {
  value: number;
  unit: Unit;
  /** "20+", ">20" or "more than 20" says more than "20" does. */
  more: boolean;
  /** As written, for messages. */
  text: string;
  index: number;
};

const CURRENCIES: [RegExp, string][] = [
  [/^(?:s\$|sgd)$/i, "sgd"],
  [/^(?:us\$|\$|usd|dollars?)$/i, "usd"],
  [/^(?:rp\.?|idr|rupiah)$/i, "idr"],
  [/^(?:€|eur|euros?)$/i, "eur"],
  [/^(?:£|gbp)$/i, "gbp"],
  [/^(?:rm|myr|ringgit)$/i, "myr"],
  [/^(?:¥|jpy|yen)$/i, "jpy"],
];
const currencyOf = (symbol: string) => CURRENCIES.find(([re]) => re.test(symbol))?.[1];
const CURRENCY_BEFORE = /(?:^|[^\p{L}])(us\$|s\$|\$|€|£|¥|rp\.?|idr|usd|sgd|eur|gbp|myr|rm|jpy)\s*$/iu;
const CURRENCY_AFTER = /^\s*(usd|idr|sgd|eur|gbp|myr|jpy|dollars?|rupiah|euros?|ringgit|yen|€)(?![\p{L}\d])/iu;

const MAGNITUDES: [RegExp, number][] = [
  [/^\s*(?:thousand|ribu|rb)(?![\p{L}\d])/iu, 1e3],
  [/^\s*(?:million|juta|jt|mio|mn)(?![\p{L}\d])/iu, 1e6],
  [/^\s*(?:billion|bn|miliar|milyar)(?![\p{L}\d])/iu, 1e9],
  [/^\s*(?:trillion|triliun|tn)(?![\p{L}\d])/iu, 1e12],
  [/^k(?![\p{L}\d])/iu, 1e3],
  [/^b(?![\p{L}\d])/iu, 1e9],
];

const UNITS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14,
  fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, dozen: 12,
  dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const DIGIT_WORDS = "one|two|three|four|five|six|seven|eight|nine";
const ID_DIGITS = "dua|tiga|empat|lima|enam|tujuh|delapan|sembilan";
const NUMBER_WORDS = new RegExp(
  `(?<![\\p{L}\\d])(?:(${Object.keys(TENS).join("|")})(?:[- ](${DIGIT_WORDS}))?|(${ID_DIGITS}) (belas|puluh)(?: (satu|${ID_DIGITS}))?|(${Object.keys(UNITS).join("|")})|(?:(?:one|a|an) )?(hundred|seratus|seribu))(?: (hundred|ratus))?(?![\\p{L}\\d])`,
  "giu",
);
const PLACES: Record<string, number> = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
const WORD_PLACE = /(?<!\p{L})(first|second|third|fourth|fifth)(?=[ -](?:place|prize|runner|winner|rank))/giu;
const VAGUE = /(?<!\p{L})(dozens|hundreds|thousands|millions|billions|puluhan|ratusan|ribuan|jutaan|miliaran)(?!\p{L})/giu;
const VAGUE_VALUE: Record<string, number> = {
  dozens: 10, puluhan: 10, hundreds: 1e2, ratusan: 1e2, thousands: 1e3, ribuan: 1e3, millions: 1e6, jutaan: 1e6, billions: 1e9, miliaran: 1e9,
};
const MULTIPLE = /(?<!\p{L})(doubl(?:e|ed|ing)|tripl(?:e|ed|ing)|quadrupl(?:e|ed|ing)|halv(?:e|ed|ing)|twice)(?!\p{L})/giu;
const PERIOD = /(?<![\p{L}\d])(Q[1-4]|H[12]|FY ?\d{2,4})(?![\p{L}\d])/gu;

function parseDigits(raw: string): number {
  const separators = raw.match(/[.,]/g) ?? [];
  if (separators.length === 0) return Number(raw);
  const last = Math.max(raw.lastIndexOf("."), raw.lastIndexOf(","));
  // 1,000 and 1.000 (Indonesian) are both a thousand; 0.125 is not.
  if (new Set(separators).size === 1 && /^[1-9]\d{0,2}([.,]\d{3})+$/.test(raw)) return Number(raw.replace(/[.,]/g, ""));
  return Number(`${raw.slice(0, last).replace(/[.,]/g, "")}.${raw.slice(last + 1)}`);
}

export function numbersIn(input: string): NumberClaim[] {
  const text = input.normalize("NFKC").replace(/[‐‑‒–—−]/g, "-");
  const found: NumberClaim[] = [];

  const finish = (base: number, start: number, end: number) => {
    const before = text.slice(Math.max(0, start - 24), start);
    const symbol = CURRENCY_BEFORE.exec(before)?.[1];
    let currency = symbol && currencyOf(symbol);
    let value = base;
    let rest = text.slice(end);
    let length = 0;
    const eat = (re: RegExp) => {
      const m = re.exec(rest);
      if (!m) return null;
      length += m[0].length;
      rest = rest.slice(m[0].length);
      return m;
    };
    let more = Boolean(eat(/^\+/));
    const magnitude = MAGNITUDES.find(([re]) => re.test(rest));
    if (magnitude) {
      eat(magnitude[0]);
      value *= magnitude[1];
    } else {
      // "Rp 5 M" is five miliar, while "IDR 5m" and "$5M" are five million.
      const m = eat(currency ? /^\s?m(?![\p{L}\d])/iu : /^m(?![\p{L}\d])/iu);
      if (m) value *= currency === "idr" && m[0].endsWith("M") ? 1e9 : 1e6;
    }
    more ||= Boolean(eat(/^\+/));
    let unit: Unit = "plain";
    if (eat(/^\s*(?:percentage points?|poin persen|ppt?)(?!\p{L})/iu)) unit = "points";
    else if (eat(/^\s*(?:%|(?:per ?cent|persen|pct)(?!\p{L}))/iu)) unit = "percent";
    else if (eat(/^(?:\s?[x×]|\s+(?:times|kali))(?![\p{L}\d])/iu)) unit = "times";
    else if (eat(/^(?:st|nd|rd|th)(?!\p{L})/iu)) unit = "ordinal";
    if (unit === "plain") {
      const after = eat(CURRENCY_AFTER)?.[1];
      currency ??= after && currencyOf(after);
      if (currency) unit = `money:${currency}`;
    }
    more ||= Boolean(eat(/^\+/));
    const lead = symbol ? before.slice(0, before.lastIndexOf(symbol)) : before;
    more ||= /(?:>|(?<!\p{L})(?:more than|lebih dari))\s*$/iu.test(lead);
    const from = symbol ? start - (before.length - before.lastIndexOf(symbol)) : start;
    found.push({ value: Number(value.toPrecision(12)), unit, more, text: text.slice(from, end + length).trim(), index: start });
  };

  for (const m of text.matchAll(/(?<![\p{L}\d.,]|[\p{L}]-)\d+(?:[.,]\d+)*/gu)) {
    // Rp500 and US$5: the letters before the digits are a currency, so the lookbehind above skipped them.
    finish(parseDigits(m[0]), m.index, m.index + m[0].length);
  }
  for (const m of text.matchAll(/(?<=(?<!\p{L})(?:rp\.?|idr|usd|sgd|eur|gbp|myr|rm|jpy))\d+(?:[.,]\d+)*/giu)) {
    if (!found.some((f) => f.index === m.index)) finish(parseDigits(m[0]), m.index, m.index + m[0].length);
  }
  for (const m of text.toLowerCase().matchAll(NUMBER_WORDS)) {
    const [whole, tens, unitOfTen, idDigit, idTen, idRest, unit, big, hundred] = m;
    const small = (w?: string) => (w === "one" || w === "satu" ? 1 : w ? (UNITS[w] ?? 0) : 0);
    let value = 0;
    if (tens) value = TENS[tens]! + small(unitOfTen);
    else if (idDigit) value = idTen === "belas" ? 10 + small(idDigit) : small(idDigit) * 10 + small(idRest);
    else if (unit) value = small(unit);
    else if (big) value = big === "seribu" ? 1000 : 100;
    if (hundred) value *= 100;
    finish(value, m.index, m.index + whole.length);
  }
  for (const m of text.matchAll(WORD_PLACE)) found.push({ value: PLACES[m[1]!.toLowerCase()]!, unit: "ordinal", more: false, text: m[0], index: m.index });
  for (const m of text.matchAll(VAGUE)) found.push({ value: VAGUE_VALUE[m[1]!.toLowerCase()]!, unit: "vague", more: false, text: m[0], index: m.index });
  for (const m of text.matchAll(MULTIPLE)) {
    const w = m[1]!.toLowerCase();
    const value = w.startsWith("tripl") ? 3 : w.startsWith("quad") ? 4 : w.startsWith("halv") ? 0.5 : 2;
    found.push({ value, unit: "times", more: false, text: m[0], index: m.index });
  }
  for (const m of text.matchAll(PERIOD)) {
    const code = m[1]!.replace(" ", "");
    found.push({ value: Number(code.replace(/\D/g, "")), unit: "period", more: false, text: m[0], index: m.index });
  }
  return found.sort((a, b) => a.index - b.index);
}

const countLike = (u: Unit) => u === "plain" || u === "ordinal";
const sameUnit = (a: NumberClaim, b: NumberClaim) =>
  a.unit === "period" || b.unit === "period" ? a.unit === b.unit && a.text.replace(/\s|\d/g, "") === b.text.replace(/\s|\d/g, "") : a.unit === b.unit || (countLike(a.unit) && countLike(b.unit));

const FACT_MORE = /(?:>|≥|\+|(?<!\p{L})(?:over|above|at least|more than|exceeding|lebih dari|di atas|minimal|setidaknya))/iu;

/** Numbers in `claim` that none of the sources state. Derived figures count as missing. */
export function numbersNotIn(claim: string, sources: string[]): NumberClaim[] {
  const known = sources.flatMap((s) => {
    const loose = FACT_MORE.test(s);
    return numbersIn(s).map((n) => ({ ...n, more: n.more || loose }));
  });
  return numbersIn(claim).filter((n) => !known.some((k) => k.value === n.value && sameUnit(n, k) && (!n.more || k.more)));
}
