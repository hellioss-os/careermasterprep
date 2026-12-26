import type { JobRequirements } from "@/lib/domain/fit";
import { windowAround } from "@/lib/jobs/text";

/** Small words that nearly every sentence has. */
const COMMON: Record<string, string> = {
  English: "the and of to with for you our we will are your this that",
  German: "und der die das mit für wir du dein deine sie ihr ist bei nicht eine einen auch oder",
  French: "et les des vous nous une dans pour avec votre notre est sur vos au aux du",
  Spanish: "y los las del para con una nuestro nuestra que por tus como más se",
  Italian: "e di che per con una del della il gli nel sono dei delle alla",
  Dutch: "en het een van je wij voor met onze jij bij zijn ook aan deze",
  Polish: "i w z na do oraz dla się nie jest nasz jako przez pracy",
  Portuguese: "e os das dos para com uma você nossa nosso não em mais ao",
  Swedish: "och att det som för med är vi dig på av ett din",
  Danish: "og at det som med er vi dig på af til en din",
  Indonesian: "dan yang untuk dengan di dari atau dalam pada kami anda akan sebagai kerja",
};
const SETS = Object.entries(COMMON).map(([name, words]) => [name, new Set(words.split(" "))] as const);

/** Languages with a script of their own, told by their letters. Kana comes before Han, which Japanese uses too. */
const SCRIPTS: [string, RegExp][] = [
  ["Japanese", /[\p{sc=Hiragana}\p{sc=Katakana}]/gu],
  ["Korean", /\p{sc=Hangul}/gu],
  ["Chinese", /\p{sc=Han}/gu],
  ["Thai", /\p{sc=Thai}/gu],
  ["Arabic", /\p{sc=Arabic}/gu],
];
/** The main language, null when it cannot be told, undefined when there is too little text to ask. */
export function textLanguage(text: string): string | null | undefined {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const script = SCRIPTS.find(([, letter]) => (text.match(letter)?.length ?? 0) > letters * 0.15);
  if (script) return script[0];
  return letters < 250 ? undefined : writtenIn(text);
}

/** The language most of the text is in, or null when it is short or mixed. */
export function writtenIn(text: string): string | null {
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  if (words.length < 60) return null;
  const ranked = SETS.map(([name, set]) => ({ name, n: words.filter((w) => set.has(w)).length })).sort((a, b) => b.n - a.n);
  const [first, second] = [ranked[0]!, ranked[1]!];
  return first.n >= words.length * 0.08 && first.n >= second.n * 1.4 ? first.name : null;
}

/** A vacancy written in German asks for German, whether it says so or not. The words shown are its own first line. */
export function withWrittenLanguage(requirements: JobRequirements, description: string): JobRequirements {
  const language = textLanguage(description);
  if (!language || language === "English" || requirements.languages.some((l) => l.language === language && !l.text.endsWith("(preferred)"))) return requirements;
  const first = description.split("\n").find((l) => l.trim().length > 40) ?? description;
  return { ...requirements, languages: [...requirements.languages.slice(0, 9), { language, text: `Written in ${language}`, quote: windowAround(first.trim(), 0, 200) }] };
}
