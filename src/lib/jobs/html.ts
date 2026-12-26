import { oneLine, tidyParagraphs } from "./text";

/*
 * A small HTML reader for one purpose: the visible words of a job page. It moves forward through the
 * page once and never looks back, so its time grows with the size of the page and no page can stall it.
 */

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ", ndash: "–", mdash: "—",
  lsquo: "‘", rsquo: "’", sbquo: "‚", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»", hellip: "…", bull: "•", middot: "·",
  copy: "©", reg: "®", trade: "™", deg: "°", times: "×", euro: "€", pound: "£", yen: "¥", cent: "¢", frac12: "½",
  eacute: "é", egrave: "è", agrave: "à", aacute: "á", ccedil: "ç", ntilde: "ñ", ouml: "ö", uuml: "ü", auml: "ä", oacute: "ó", iacute: "í",
};

export const decodeEntities = (s: string) =>
  s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}\d{0,2}));/gi, (whole, dec: string, hex: string, name: string) => {
    if (name) return NAMED[name] ?? NAMED[name.toLowerCase()] ?? whole;
    const code = dec ? Number(dec) : parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  });

const words = (s: string) => new Set(s.split(" "));
/** Their content is not markup, so it runs to the matching end tag whatever it contains. */
const RAW = words("script style textarea title iframe noembed noframes xmp");
const VOID = words("area base br col embed hr img input link meta source track wbr");
/** Never part of the job text. */
const DROPPED = words("noscript template svg math nav footer button select label legend dialog object video audio canvas");
const PARAGRAPH = words("p h1 h2 h3 h4 h5 h6 ul ol dl table blockquote section article header");
const LINE = words("div br tr dt dd hr main aside form fieldset figure figcaption address pre");
/** Anything that ends an unclosed <p>. */
const ENDS_P = new Set([...PARAGRAPH, "div", "main", "aside", "form", "hr", "pre", "address"]);

export type PageContent = {
  title: string | null;
  /** h1 and h2, in page order. */
  headings: { level: 1 | 2; text: string }[];
  /** Raw content of each JSON-LD script. */
  jsonLd: string[];
  /** Visible text with paragraphs, from <main> or <article> when there is enough of it. */
  text: string;
  hasPassword: boolean;
};

const isNameStart = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122);
const isSpace = (c: number) => c === 32 || (c >= 9 && c <= 13);

export function readHtml(html: string): PageContent {
  const page: PageContent = { title: null, headings: [], jsonLd: [], text: "", hasPassword: false };
  const all: string[] = [];
  const main: string[] = [];
  let mainDepth = 0;
  let heading: { level: 1 | 2; parts: string[] } | null = null;
  /** The hidden element we are inside, and how many of the same name are open in it. */
  let skip: { name: string; depth: number } | null = null;
  let pos = 0;

  const emit = (s: string) => {
    if (skip || !s) return;
    all.push(s);
    if (mainDepth) main.push(s);
    heading?.parts.push(s);
  };
  const emitText = (s: string) => emit(decodeEntities(s).replace(/\s+/g, " "));
  const closeHeading = () => {
    const text = heading && oneLine(heading.parts.join(""));
    if (heading && text) page.headings.push({ level: heading.level, text });
    heading = null;
  };

  while (pos < html.length) {
    const lt = html.indexOf("<", pos);
    if (lt === -1) {
      emitText(html.slice(pos));
      break;
    }
    if (lt > pos) emitText(html.slice(pos, lt));

    if (html.startsWith("<!--", lt)) {
      const end = html.indexOf("-->", lt + 2);
      if (end === -1) break;
      pos = end + 3;
      continue;
    }
    const closing = html[lt + 1] === "/";
    const nameAt = lt + (closing ? 2 : 1);
    if (!isNameStart(html.charCodeAt(nameAt))) {
      // "<!doctype>", "<?xml>" and "</>" are dropped. "a < b" is text.
      if (closing || html[lt + 1] === "!" || html[lt + 1] === "?") {
        const end = html.indexOf(">", lt);
        if (end === -1) break;
        pos = end + 1;
      } else {
        emit("<");
        pos = lt + 1;
      }
      continue;
    }

    let i = nameAt;
    while (i < html.length && !isSpace(html.charCodeAt(i)) && html[i] !== "/" && html[i] !== ">") i++;
    const name = html.slice(nameAt, i).toLowerCase();
    const attrs = new Map<string, string>();
    // Attributes, so that a ">" inside quotes does not end the tag.
    while (i < html.length && html[i] !== ">") {
      if (isSpace(html.charCodeAt(i)) || html[i] === "/") {
        i++;
        continue;
      }
      const keyAt = i++;
      while (i < html.length && !isSpace(html.charCodeAt(i)) && html[i] !== "/" && html[i] !== ">" && html[i] !== "=") i++;
      const key = html.slice(keyAt, i).toLowerCase();
      while (i < html.length && isSpace(html.charCodeAt(i))) i++;
      let value = "";
      if (html[i] === "=") {
        i++;
        while (i < html.length && isSpace(html.charCodeAt(i))) i++;
        const quote = html[i];
        if (quote === '"' || quote === "'") {
          const end = html.indexOf(quote, i + 1);
          value = html.slice(i + 1, end === -1 ? undefined : end);
          i = end === -1 ? html.length : end + 1;
        } else {
          const valueAt = i;
          while (i < html.length && !isSpace(html.charCodeAt(i)) && html[i] !== ">") i++;
          value = html.slice(valueAt, i);
        }
      }
      if (!attrs.has(key) && attrs.size < 100) attrs.set(key, value);
    }
    if (i >= html.length) break;
    pos = i + 1;

    if (!closing && RAW.has(name)) {
      const endTag = new RegExp(`</${name}(?=[\\s/>])`, "gi");
      endTag.lastIndex = pos;
      const end = endTag.exec(html);
      const content = html.slice(pos, end ? end.index : undefined);
      if (name === "script" && /ld\+json/i.test(attrs.get("type") ?? "") && page.jsonLd.length < 50) page.jsonLd.push(content);
      if (name === "title" && !skip) page.title ??= oneLine(decodeEntities(content)) || null;
      if (!end) break;
      const gt = html.indexOf(">", end.index);
      if (gt === -1) break;
      pos = gt + 1;
      continue;
    }

    if (name === "input" && /^password$/i.test(attrs.get("type") ?? "")) page.hasPassword = true;

    if (skip) {
      const inside: { name: string; depth: number } = skip;
      if (name === inside.name && inside.name !== "p") {
        inside.depth += closing ? -1 : 1;
        if (inside.depth === 0) skip = null;
        continue;
      }
      if (inside.name !== "p" || !(closing ? name === "p" : ENDS_P.has(name))) continue;
      skip = null;
      if (closing) continue;
    }

    if (!closing && !VOID.has(name)) {
      const style = attrs.get("style") ?? "";
      const hidden =
        DROPPED.has(name) ||
        attrs.has("hidden") ||
        /^true$/i.test(attrs.get("aria-hidden") ?? "") ||
        /(display\s{0,9}:\s{0,9}none|visibility\s{0,9}:\s{0,9}hidden|font-size\s{0,9}:\s{0,9}0(?![.\d]))/i.test(style);
      if (hidden) {
        skip = { name, depth: 1 };
        continue;
      }
    }

    if (name === "h1" || name === "h2") {
      closeHeading();
      if (!closing) heading = { level: name === "h1" ? 1 : 2, parts: [] };
    }
    if (name === "main" || name === "article") mainDepth = Math.max(0, mainDepth + (closing ? -1 : 1));
    if (PARAGRAPH.has(name)) emit("\n\n");
    else if (name === "li") emit(closing ? "" : "\n- ");
    else if (LINE.has(name)) emit("\n");
    else if (name === "td" || name === "th") emit(" ");
  }
  closeHeading();

  // <li><p>text</p></li> would leave its marker alone on a line.
  const finish = (parts: string[]) => tidyParagraphs(parts.join("")).replace(/^-\n+(?=[^\n-])/gm, "- ");
  const mainText = finish(main);
  page.text = mainText.length >= 200 ? mainText : finish(all);
  return page;
}

/** Job boards often store the description as escaped HTML inside JSON, so tags may need decoding first. */
export const htmlToText = (html: string) => readHtml(/<[a-z!/]/i.test(html) ? html : decodeEntities(html)).text;
