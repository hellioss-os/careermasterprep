/** Skills a CV can claim, with the other ways people write them. Used to notice a claim, never to add one. */
const SKILLS: string[][] = [
  ["excel", "ms excel", "microsoft excel"],
  ["powerpoint", "power point", "ms powerpoint", "microsoft powerpoint", "ppt"],
  ["microsoft word", "ms word"],
  ["microsoft office", "ms office", "office 365", "microsoft 365"],
  ["google sheets"], ["google analytics"], ["google ads"], ["google workspace"],
  ["sql", "mysql", "postgresql", "bigquery"],
  ["python", "pandas", "numpy"], ["rstudio", "r programming"], ["java"], ["javascript"], ["typescript"], ["c++"], ["c#"], ["vba"], ["matlab"], ["html"], ["css"], ["php"], ["golang"],
  ["tableau"], ["power bi", "powerbi"], ["looker", "looker studio", "data studio"], ["alteryx"], ["power query"], ["spss"], ["stata"], ["eviews"], ["sas"],
  ["sap"], ["salesforce"], ["hubspot"], ["oracle"], ["netsuite"], ["bloomberg", "bloomberg terminal"], ["capital iq"], ["factset"], ["refinitiv"],
  ["figma"], ["canva"], ["photoshop"], ["illustrator"], ["miro"], ["notion"], ["jira"], ["asana"], ["trello"], ["slack"],
  ["financial modelling", "financial modeling", "financial model", "financial models", "pemodelan keuangan"],
  ["valuation", "dcf", "discounted cash flow"], ["regression", "regression analysis", "regresi"], ["machine learning"], ["deep learning"], ["a/b testing", "ab testing"],
  ["market sizing"], ["due diligence"], ["scrum"], ["agile"], ["six sigma", "lean six sigma"], ["pivot tables", "pivot table"], ["vlookup"], ["xlookup"],
  ["data visualisation", "data visualization"], ["web scraping"], ["seo"], ["sem"], ["copywriting"], ["cfa"], ["cpa"], ["frm"], ["gmat"], ["toefl"], ["ielts"],
  ["mandarin", "chinese"], ["japanese", "jepang"], ["korean"], ["french"], ["german"], ["spanish"], ["arabic"], ["dutch"], ["cantonese"],
  ["bahasa indonesia", "indonesian language"], ["malay", "bahasa melayu"],
];
const LEVELS = ["advanced", "expert", "fluent", "native", "proficient", "certified", "mastery", "mahir", "fasih"];

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const word = (s: string) => new RegExp(`(?<![\\p{L}\\d])${escape(s)}(?![\\p{L}\\d+#])`, "iu");
/** Everyday words too. In running text these count as a tool only with a capital: "excel at", "the notion that". */
const ALSO_WORDS = new Set(["excel", "notion", "slack", "oracle", "illustrator", "agile", "sem", "sas", "sap"]);
const LEXICON = SKILLS.map((names) => ({ names, res: names.map(word) }));
const LEVEL_RES = LEVELS.map((name) => ({ name, re: word(name) }));

export const hasWord = (text: string, term: string) => word(term.trim()).test(text);

/** Skills named in `text`, each with whether `known` has it under any of its names. */
export function skillsIn(text: string, known: string): { name: string; known: boolean }[] {
  return LEXICON.flatMap(({ res }) => {
    const hit = res.map((re) => re.exec(text)?.[0]).find((h) => h && !(ALSO_WORDS.has(h) && h === h.toLowerCase()));
    return hit ? [{ name: hit, known: res.some((re) => re.test(known)) }] : [];
  });
}

/** True when the skill, under any of its names, is in `known`. */
export function knowsSkill(skill: string, known: string): boolean {
  if (hasWord(known, skill)) return true;
  const group = LEXICON.find(({ names }) => names.includes(skill.trim().toLowerCase()));
  return group ? group.res.some((re) => re.test(known)) : false;
}

export const levelsIn = (text: string) => LEVEL_RES.filter(({ re }) => re.test(text)).map(({ name }) => name);
export const isSkillWord = (token: string) => LEXICON.some(({ names }) => names.some((n) => n.split(" ").includes(token)));

/** Splits "Tools: Excel (pivot tables, VBA), SQL" into its items, keeping brackets whole. */
export function splitSkills(line: string): string[] {
  const body = line.replace(/^[^:,]{1,40}:\s*/, "");
  const items: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of body) {
    if (ch === "(") depth++;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && /[,;|•·\n\t]/.test(ch)) {
      items.push(current);
      current = "";
    } else current += ch;
  }
  items.push(current);
  return items.map((i) => i.trim().replace(/^(?:and|dan|&)\s+/i, "").replace(/[.]$/, "").trim()).filter(Boolean);
}
