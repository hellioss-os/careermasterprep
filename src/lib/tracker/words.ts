const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

/** "two", "Two", "12" */
export function countWord(n: number, capital = false) {
  const word = WORDS[n] ?? String(n);
  return capital ? word[0]!.toUpperCase() + word.slice(1) : word;
}

/** Keeps a title to a few lines when a company name is very long. */
export function shortName(name: string, max = 40) {
  return name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name;
}
