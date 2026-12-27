import { describe, expect, it, vi } from "vitest";
import { parseRobots, robotsAllow } from "@/lib/discovery/robots";
import { searchOnlyPlatform } from "@/lib/discovery/search-only";
import { createReader } from "@/server/discovery/http";
import { isAllowed, openAllowed } from "@/server/discovery/robots";

const allow = (text: string, path: string) => robotsAllow(parseRobots(text, "MasterPrepCareer"), `https://careers.example.com${path}`);

describe("the rules of a robots.txt", () => {
  it.each([
    ["no rules", "", "/job/1", true],
    ["an empty disallow", "User-agent: *\nDisallow:", "/job/1", true],
    ["everything closed", "User-agent: *\nDisallow: /", "/job/1", false],
    ["the longest rule wins", "User-agent: *\nDisallow: /\nAllow: /careers", "/careers/job/1", true],
    ["the longest rule wins the other way", "User-agent: *\nAllow: /careers\nDisallow: /careers/private", "/careers/private/1", false],
    ["an allowance wins a tie", "User-agent: *\nDisallow: /job\nAllow: /job", "/job/1", true],
    ["a wildcard", "User-agent: *\nDisallow: */careers/jobsearch?", "/sg-en/careers/jobsearch?q=a", false],
    ["a wildcard that does not fit", "User-agent: *\nDisallow: */careers/jobsearch?", "/sg-en/careers/jobdetails?id=1", true],
    ["an end mark", "User-agent: *\nDisallow: /*.pdf$", "/a/b.pdf", false],
    ["an end mark further on", "User-agent: *\nDisallow: /*.pdf$", "/a/b.pdf?x=1", true],
    ["only the front page", "User-agent: *\nDisallow: /\nAllow: /$", "/job", false],
    ["our own name before the star", "User-agent: *\nDisallow:\n\nUser-agent: masterprepcareer\nDisallow: /job", "/job/1", false],
    ["another program's rules", "User-agent: OtherBot\nDisallow: /", "/job/1", true],
    ["several names for one group", "User-agent: OtherBot\nUser-agent: *\nDisallow: /job", "/job/1", false],
    ["a comment and odd spacing", "user-agent : * # all\n disallow : /job # no", "/job/1", false],
    ["the same letter in two spellings", "User-agent: *\nDisallow: /caf%c3%a9", "/caf%C3%A9/1", false],
  ])("%s", (_, text, path, expected) => {
    expect(allow(text, path)).toBe(expected);
  });

  it("reads the pause a site asks for", () => {
    expect(parseRobots("User-agent: *\nCrawl-delay: 5\nDisallow: /x", "a").delay).toBe(5);
  });

  it("takes no longer for a hostile pattern", () => {
    const started = Date.now();
    allow(`User-agent: *\nDisallow: /${"*a".repeat(2000)}$`, `/${"a".repeat(5000)}b`);
    expect(Date.now() - started).toBeLessThan(500);
  });
});

const answering = (answers: Record<string, () => Response>) => {
  const fetch = vi.fn(async (input: string | URL | Request) => (answers[String(input)] ?? (() => new Response("", { status: 404 })))());
  return { fetch, reader: createReader({ fetch: fetch as unknown as typeof globalThis.fetch, sleep: async () => {}, pauseMs: 0 }) };
};
const robots = "https://careers.example.com/robots.txt";
const page = "https://careers.example.com/job/1";

describe("asking before reading", () => {
  it("asks a site once in a run", async () => {
    const { fetch, reader } = answering({ [robots]: () => new Response("User-agent: *\nDisallow: /private") });
    expect(await isAllowed(page, reader)).toBe(true);
    expect(await isAllowed("https://careers.example.com/private/2", reader)).toBe(false);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    [404, true],
    [403, true],
    [500, false],
  ])("a rules file that answers %i", async (status, expected) => {
    const { reader } = answering({ [robots]: () => new Response("", { status }) });
    expect(await isAllowed(page, reader)).toBe(expected);
  });

  it("says that it was asked to slow down, and does not ask for the page", async () => {
    const { fetch, reader } = answering({ [robots]: () => new Response("", { status: 429 }) });
    await expect(openAllowed(page, reader)).rejects.toMatchObject({ message: "The source asked us to slow down.", status: 429 });
    await expect(openAllowed(page, reader)).rejects.toMatchObject({ status: 429 });
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([robots, robots]);
  });

  it("does not read when the site is silent", async () => {
    const { reader } = answering({
      [robots]: () => {
        throw new TypeError("fetch failed");
      },
    });
    expect(await isAllowed(page, reader)).toBe(false);
  });

  it("follows a redirect only where it is allowed and on the same site", async () => {
    const to = (location: string) => () => new Response(null, { status: 302, headers: { location } });
    const { fetch, reader } = answering({
      [robots]: () => new Response("User-agent: *\nDisallow: /closed"),
      [page]: to("/job/1/new"),
      "https://careers.example.com/job/1/new": () => new Response("text"),
      "https://careers.example.com/job/2": to("/closed/2"),
      "https://careers.example.com/job/3": to("https://elsewhere.example.org/3"),
      "https://careers.example.com/job/4": to("https://www.linkedin.com/jobs/view/4"),
    });
    expect((await openAllowed(page, reader)).url).toBe("https://careers.example.com/job/1/new");
    await expect(openAllowed("https://careers.example.com/job/2", reader)).rejects.toThrow(/do not allow/);
    await expect(openAllowed("https://careers.example.com/job/3", reader)).rejects.toThrow(/another site/);
    await expect(openAllowed("https://careers.example.com/job/4", reader)).rejects.toThrow(/another site/);
    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).hostname)).toEqual(expect.not.arrayContaining(["www.linkedin.com", "elsewhere.example.org"]));
  });
});

describe("job boards that forbid programs", () => {
  const closed = ["https://www.linkedin.com/jobs/view/1", "https://id.linkedin.com/jobs", "https://lnkd.in/x", "https://id.indeed.com/viewjob?jk=1", "https://www.glassdoor.co.uk/job", "https://glints.com/id/opportunities", "https://id.jobstreet.com/job/1", "https://www.jobstreet.co.id/x", "https://www.seek.com.au/job/1"];

  it.each(closed)("no request leaves for %s", async (url) => {
    const { fetch, reader } = answering({});
    await expect(reader.open(url)).rejects.toThrow(/does not allow/);
    await expect(reader.text(url)).rejects.toThrow(/does not allow/);
    await expect(reader.json(url)).rejects.toThrow(/does not allow/);
    await expect(openAllowed(url, reader)).rejects.toThrow();
    expect(await isAllowed(url, reader)).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("does not mistake other names for them", () => {
    for (const host of ["careers.example.com", "indeedcareers.com", "notlinkedin.com", "linkedin.example.com"]) expect(searchOnlyPlatform(host)).toBeNull();
  });

  it.each(["http://careers.example.com/", "https://127.0.0.1/", "https://localhost/", "https://[::1]/", "https://careers.example.com:8443/", "https://user:pw@careers.example.com/", "file:///etc/passwd"])("nor for %s", async (url) => {
    const { fetch, reader } = answering({});
    await expect(reader.open(url)).rejects.toThrow(/public website/);
    expect(fetch).not.toHaveBeenCalled();
  });
});
