export type Robots = { rules: { allow: boolean; path: string }[]; /** Seconds a site asks to wait between requests. */ delay: number | null };

/** The rules of a robots.txt for one agent: the groups that name it, or else the groups for everyone. */
export function parseRobots(text: string, agent: string): Robots {
  type Group = { agents: string[]; rules: Robots["rules"]; delay: number | null };
  const groups: Group[] = [];
  let naming = false;
  for (const raw of text.replace(/^\uFEFF/, "").slice(0, 500_000).split(/\r\n?|\n/)) {
    const line = /^\s*([a-z-]+)\s*:\s*(.*)$/i.exec(raw.replace(/#.*$/, ""));
    if (!line) continue;
    const name = line[1]!.toLowerCase();
    const value = line[2]!.trim();
    if (name === "user-agent") {
      if (!naming) groups.push({ agents: [], rules: [], delay: null });
      groups.at(-1)!.agents.push(value.toLowerCase().split(/[/\s]/)[0]!);
      naming = true;
      continue;
    }
    const group = groups.at(-1);
    // A line such as "Sitemap:" belongs to no group and does not end the list of names.
    if (name !== "allow" && name !== "disallow" && name !== "crawl-delay") continue;
    naming = false;
    if (!group) continue;
    if (name === "crawl-delay") group.delay = Number(value) > 0 ? Number(value) : group.delay;
    else if (value) group.rules.push({ allow: name === "allow", path: value });
  }
  const mine = groups.filter((g) => g.agents.includes(agent.toLowerCase()));
  const used = mine.length ? mine : groups.filter((g) => g.agents.includes("*"));
  return { rules: used.flatMap((g) => g.rules), delay: Math.max(0, ...used.map((g) => g.delay ?? 0)) || null };
}

/** One spelling for "%7E" and "~", "ü" and "%C3%BC". */
const plain = (path: string) => {
  const encoded = path.replace(/[^\x21-\x7e]+/g, encodeURIComponent);
  return encoded.replace(/%[\da-f]{2}/gi, (code) => {
    const char = String.fromCharCode(parseInt(code.slice(1), 16));
    return /[\w.~-]/.test(char) ? char : code.toUpperCase();
  });
};

/** `*` is any run of characters and a `$` at the end is the end of the address. Pieces are looked for left to right, so no pattern is slow. */
function matches(pattern: string, path: string): boolean {
  const ends = pattern.endsWith("$");
  const pieces = (ends ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(pieces[0]!)) return false;
  let at = pieces[0]!.length;
  for (const piece of pieces.slice(1, ends ? -1 : undefined)) {
    const found = path.indexOf(piece, at);
    if (found === -1) return false;
    at = found + piece.length;
  }
  if (!ends) return true;
  const last = pieces.length > 1 ? pieces.at(-1)! : "";
  return pieces.length > 1 ? path.length - last.length >= at && path.endsWith(last) : at === path.length;
}

/** The longest rule that fits the address decides, and an allowance wins a tie. */
export function robotsAllow({ rules }: Robots, address: string): boolean {
  const url = new URL(address);
  const path = plain(url.pathname + url.search);
  let best = { length: -1, allow: true };
  for (const rule of rules) {
    const pattern = plain(rule.path);
    if (pattern.length < best.length || (pattern.length === best.length && !rule.allow) || !matches(pattern, path)) continue;
    best = { length: pattern.length, allow: rule.allow };
  }
  return best.allow;
}
