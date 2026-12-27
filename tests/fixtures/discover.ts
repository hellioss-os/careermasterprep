import { PLATFORM_LABELS, PLATFORMS, type Platform, type PlatformState, type PlatformStatus, type Recommendation, type RecommendationGroup, type RecommendationPage, type SourceStatus } from "@/lib/domain/discovery";

/* Made-up vacancies for tests only. Nothing in src may import this file. */

const NOW = new Date("2026-12-27T03:00:00Z");
let made = 0;

export function recommendation(posting: Partial<Recommendation["posting"]> = {}, rest: Partial<Omit<Recommendation, "posting">> = {}): Recommendation {
  const n = ++made;
  return {
    posting: {
      id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, title: `Analyst ${n}`, company: "Example Advisory", location: "Singapore", countries: ["SG"], url: `https://employer.example/jobs/${n}`,
      adapter: "careers", platform: "company", via: "sitemap", applyUrl: `https://employer.example/jobs/${n}/apply`, employmentType: "Full time", textKind: "full", verification: "verified", verifiedAt: NOW,
      postedOn: "2026-12-20", deadline: null, firstSeenAt: NOW, lastSeenAt: NOW, ...posting,
    },
    alsoOn: [], otherPlaces: [], group: "unverified", sponsorship: { status: "unknown", evidence: [] }, graduation: { verdict: "not_stated", quote: null }, reasons: ["The vacancy does not say who may apply."],
    relevance: 72, relevanceReasons: ["The title matches a role in your goals.", "It asks for no earlier experience."], savedJobId: null, ...rest,
  };
}

/** What a job board shows through a search index: a title, a place and a few words. */
export const excerpt = (platform: Platform = "linkedin", posting: Partial<Recommendation["posting"]> = {}, rest: Partial<Omit<Recommendation, "posting">> = {}) =>
  recommendation({ platform, adapter: "search", via: "search", textKind: "snippet", verification: "unverified", verifiedAt: null, applyUrl: null, postedOn: null, url: `https://${platform}.example/jobs/1`, ...posting }, rest);

export const platformStatuses = (states: PlatformState[]): PlatformStatus[] =>
  states.map((state, i) => ({
    platform: PLATFORMS[i]!, state, note: `What is read from ${PLATFORM_LABELS[PLATFORMS[i]!]}.`, openRoles: state === "working" ? 12 : 0, checkedAt: state === "not_read_yet" || state === "needs_setup" ? null : NOW,
    problem: state === "failing" ? "The site answered with an error three times in a row." : null,
  }));

const LONG = "Graduate Associate Consultant, Strategy, Operations and Transformation Programme for International Business Development 2027 Intake (Southeast Asia and Australia)";

/** `size` vacancies of every kind the list can show, long names and excerpts among them. */
export function vacancies(size: number): Recommendation[] {
  const groups: RecommendationGroup[] = ["sponsored", "open_to_you", "unverified", "excluded"];
  return Array.from({ length: size }, (_, i) => {
    const group = groups[i % 4]!;
    const rest: Partial<Omit<Recommendation, "posting">> = {
      group,
      relevance: i % 9 === 8 ? null : 95 - i,
      alsoOn: i % 3 === 0 ? [{ platform: "linkedin", url: "https://linkedin.example/1", lastSeenAt: NOW }, { platform: "jobstreet", url: "https://jobstreet.example/1", lastSeenAt: NOW }, { platform: "glints", url: "https://glints.example/1", lastSeenAt: NOW }] : [],
      sponsorship: { status: group === "sponsored" ? "explicit" : group === "excluded" ? "authorization_required" : i % 2 ? "unknown" : "possible", evidence: [{ claim: "The vacancy says something about permits.", excerpt: "Made-up words of a made-up vacancy.", sourceName: "Example vacancy", sourceUrl: "https://employer.example/jobs/1", sourceDate: null, checkedOn: "2026-12-27", jurisdiction: "SG" }] },
      graduation: i % 5 === 1 ? { verdict: "fits", quote: "Graduating in 2027" } : i % 5 === 3 ? { verdict: "does_not_fit", quote: "Graduated in 2025" } : { verdict: "not_stated", quote: null },
    };
    if (i % 4 === 2) return excerpt(i % 8 === 2 ? "linkedin" : "glassdoor", i === 2 ? { title: LONG, company: "Example Advisory International Holdings (Southeast Asia) Private Limited", location: null, countries: [] } : {}, { ...rest, relevance: 60 });
    return recommendation({ deadline: i % 4 === 0 ? "2026-12-30" : null, ...(i === 3 && { title: LONG }) }, rest);
  });
}

const source = (over: Partial<SourceStatus>): SourceStatus => ({ adapter: "careers", board: "example", company: "Example Advisory", ok: true, problem: null, openRoles: 4, checkedAt: NOW, ...over });

export function discoverPage(items: Recommendation[], over: Partial<RecommendationPage> = {}): RecommendationPage {
  const counts = { open_to_you: 0, sponsored: 0, unverified: 0, excluded: 0 };
  for (const item of items) counts[item.group]++;
  return {
    items, total: items.length, counts, refreshedAt: NOW,
    sources: [source({}), source({ adapter: "greenhouse", board: "two", company: "Second Example" }), source({ adapter: "lever", board: "three", company: "Third Example", ok: false, problem: "The site did not answer in time." })],
    platforms: platformStatuses(["working", "working", "working", "failing", "working", "failing", "partial", "partial", "failing", "needs_setup", "not_read_yet"]),
    ...over,
  };
}
