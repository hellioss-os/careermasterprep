import "server-only";
import { parseRobots, robotsAllow, type Robots } from "@/lib/discovery/robots";
import { AGENT_NAME, SourceProblem, type Reader } from "./http";

const MAX_HOPS = 4;
/** A site that asks for more than this between requests is read at this pace, and gets fewer requests in one run. */
const LONGEST_PAUSE_S = 20;

/** Null: the site did not answer for its rules, so nothing on it is read now. Kept for one reader, which is one run. */
const known = new WeakMap<Reader, Map<string, Promise<Robots | null>>>();

async function readRobots(origin: string, reader: Reader): Promise<Robots | null> {
  try {
    let url = `${origin}/robots.txt`;
    for (let hop = 0; hop < MAX_HOPS; hop++) {
      const answer = await reader.open(url);
      if ("redirect" in answer) {
        // Rules that moved to another site are not this site's rules, and the address could be anything.
        if (siteOf(answer.redirect) !== siteOf(origin)) return null;
        url = answer.redirect;
        continue;
      }
      const robots = parseRobots(new TextDecoder().decode(answer.bytes), AGENT_NAME);
      if (robots.delay) reader.slowTo(Math.min(robots.delay, LONGEST_PAUSE_S) * 1000);
      return robots;
    }
    return { rules: [], delay: null };
  } catch (error) {
    if (!(error instanceof SourceProblem)) throw error;
    // The source is busy with us or with others. That is no answer about its rules, and it is said as it is.
    if (error.status === 429) throw error;
    // "Not found" and "forbidden" mean that there are no rules. An error or silence mean not now.
    return error.status !== null && error.status < 500 ? { rules: [], delay: null } : null;
  }
}

function robotsOf(url: string, reader: Reader): Promise<Robots | null> {
  const { origin } = new URL(url);
  const ofRun = known.get(reader) ?? new Map<string, Promise<Robots | null>>();
  known.set(reader, ofRun);
  const answer = ofRun.get(origin) ?? readRobots(origin, reader);
  ofRun.set(origin, answer);
  return answer;
}

/** Whether the site's robots.txt lets this app read an address. No request leaves for job boards that forbid it. */
export async function isAllowed(url: string, reader: Reader): Promise<boolean> {
  if (!URL.canParse(url)) return false;
  const robots = await robotsOf(url, reader);
  return robots !== null && robotsAllow(robots, url);
}

export const siteOf = (url: string) => new URL(url).hostname.toLowerCase().replace(/^www\./, "");

/** Reads an address after asking robots.txt, also for every redirect. A page that moved to another site is not followed. */
export async function openAllowed(start: string, reader: Reader): Promise<{ url: string; bytes: Uint8Array }> {
  let url = start;
  for (let hop = 0; hop < MAX_HOPS; hop++) {
    if (!(await isAllowed(url, reader))) {
      if (reader.timeLeft() < 1000) throw new SourceProblem("There was no time left to read it. It is first in line next time.");
      throw new SourceProblem((await robotsOf(url, reader)) ? "The site's rules for programs do not allow reading this page." : "The site did not answer when asked for its rules for programs.");
    }
    const answer = await reader.open(url);
    if ("bytes" in answer) return { url, bytes: answer.bytes };
    if (siteOf(answer.redirect) !== siteOf(start)) throw new SourceProblem("The page has moved to another site.");
    url = answer.redirect;
  }
  throw new SourceProblem("The page sends its readers around in circles.");
}
