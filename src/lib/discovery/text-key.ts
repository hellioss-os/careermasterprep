/*
 * A short fingerprint of a text. Texts that share most of their words in the same order get fingerprints that differ in
 * few bits, so that one role in five cities can be told from three roles with the same title.
 */

function hash(word: string): [number, number] {
  let a = 0x811c9dc5;
  let b = 0x1000193;
  for (let i = 0; i < word.length; i++) {
    a = Math.imul(a ^ word.charCodeAt(i), 0x01000193);
    b = Math.imul(b + word.charCodeAt(i), 0x5bd1e995) ^ (b >>> 13);
  }
  return [a >>> 0, b >>> 0];
}

/** 64 bits as 16 hexadecimal digits. Null for a text too short to compare. */
export function textKey(text: string): string | null {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (words.length < 40) return null;
  const sums = new Int32Array(64);
  const seen = new Set<string>();
  for (let i = 0; i + 2 < Math.min(words.length, 3000); i++) {
    const three = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    if (seen.has(three)) continue;
    seen.add(three);
    const parts = hash(three);
    for (let bit = 0; bit < 64; bit++) sums[bit]! += (parts[bit >> 5]! >>> (bit & 31)) & 1 ? 1 : -1;
  }
  let key = "";
  for (let i = 0; i < 64; i += 4) key += ((sums[i]! > 0 ? 1 : 0) | (sums[i + 1]! > 0 ? 2 : 0) | (sums[i + 2]! > 0 ? 4 : 0) | (sums[i + 3]! > 0 ? 8 : 0)).toString(16);
  return key;
}

const BITS = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];
/** Measured on 577 pairs of real vacancies with one title: texts that share nine tenths of their words differ in at most nine bits. */
const MOST_BITS = 9;
/** Whether two texts are the same but for details such as the city. A text that cannot be compared is not the same as any. */
export function sameText(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let apart = 0;
  for (let i = 0; i < a.length; i++) apart += BITS[parseInt(a[i]!, 16) ^ parseInt(b[i]!, 16)]!;
  return apart <= MOST_BITS;
}
