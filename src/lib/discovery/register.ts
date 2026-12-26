import { normalise } from "@/lib/jobs/text";
import type { RegisterEntry } from "./sponsorship";

/** One line of a CSV file that may have quoted fields with commas and doubled quotes. */
export function csvFields(line: string): string[] {
  const out: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      out.push(field);
      field = "";
    } else field += c;
  }
  return [...out, field].map((f) => f.trim());
}

/** Same letters and digits. Nothing is left out, so "Example Ltd" and "Example UK Ltd" stay two companies. */
export const registerKey = (name: string) => normalise(name);

/**
 * The entries for exactly these names. Only organisations that can sponsor new workers on the Skilled Worker route
 * count: that route, with an A rating. Null when the file no longer has the columns this reads.
 */
export function parseRegister(csv: string, names: string[]): RegisterEntry[] | null {
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/);
  const header = csvFields(lines[0] ?? "").map((h) => h.toLowerCase());
  const [name, town, rating, route] = ["organisation name", "town/city", "type & rating", "route"].map((h) => header.indexOf(h)) as [number, number, number, number];
  if (Math.min(name, town, rating, route) < 0 || lines.length < 1000) return null;
  const wanted = new Set(names.map(registerKey));
  return lines.slice(1).flatMap((line) => {
    if (!line.includes("Skilled Worker")) return [];
    const f = csvFields(line);
    return f[route] === "Skilled Worker" && /^Worker \(A\b/.test(f[rating] ?? "") && wanted.has(registerKey(f[name]!)) ? [{ name: f[name]!, town: f[town]!, rating: f[rating]! }] : [];
  });
}

/** The page links to the file of the day, whose name ends in its date. */
export function findRegisterFile(html: string): { url: string; date: string | null } | null {
  const url = /https:\/\/assets\.publishing\.service\.gov\.uk\/[^"'\s<>]*worker[^"'\s<>]*\.csv/i.exec(html)?.[0];
  return url ? { url, date: /(\d{4}-\d{2}-\d{2})\.csv$/.exec(url)?.[1] ?? null } : null;
}
