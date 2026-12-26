import "server-only";
import { cookies } from "next/headers";
import type { ActionResult } from "@/lib/action";
import type { CurrentUser } from "@/lib/auth/user";
import type { Recommendation, RecommendationFilters, RecommendationGroup, RecommendationPage, SourceStatus } from "@/lib/domain/discovery";
import type { Evidence, Sponsorship } from "@/lib/domain/mobility";
import type { CvTemplate } from "@/lib/domain/preparation";
import { UserError } from "@/lib/errors";

/*
 * Stand-in for the discovery and preparation modules, for development and tests. Every employer says "(made up)"
 * and every link goes to example.com. In production it holds no vacancies at all and every action refuses.
 * The cookie "discover-fixture" picks a state: a number of vacancies, "never", "failed" or "partial".
 */
export const PAGE_SIZE = 25;
const COOLDOWN_MS = 60 * 60 * 1000;
export const nextRefreshAt = (refreshedAt: Date | null) => (refreshedAt ? new Date(refreshedAt.getTime() + COOLDOWN_MS) : null);

const NOTHING: RecommendationPage = { items: [], total: 0, counts: { open_to_you: 0, sponsored: 0, unverified: 0, excluded: 0 }, refreshedAt: null, sources: [] };
const inUse = () => process.env.NODE_ENV !== "production";
const refuse = () => {
  if (!inUse()) throw new UserError("This is not available yet. Nothing was changed.");
};

const dismissed = new Set<string>();
const saved = new Map<string, string>();
const postingId = (i: number) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
const day = (n: number) => daysAgo(n).toISOString().slice(0, 10);

const ROLES = ["Business Analyst", "Associate Consultant, Strategy and Transformation", "Graduate Programme 2027: Commercial Analytics, Pricing and Revenue Operations (12-month rotation)", "Operations Analyst", "Finance Analyst"];
const COMPANIES = ["Tanjung Advisory (made up)", "Wijayakusuma-Vandenberghe International Management Consultancy and Partners Holdings (made up)", "Orchard Row (made up)"];
const PLACES: [string | null, string[]][] = [["Jakarta, Indonesia", ["ID"]], ["Singapore", ["SG"]], ["London, United Kingdom", ["GB"]], ["Sydney or Melbourne, New South Wales and Victoria, Australia, hybrid", ["AU"]], [null, []]];
const ORDER: RecommendationGroup[] = ["open_to_you", "sponsored", "unverified", "excluded"];

function make(i: number, of: number): Recommendation {
  const group = ORDER[Math.min(3, Math.floor((i / Math.max(of, 4)) * 4))]!;
  const [location, countries] = group === "open_to_you" ? PLACES[0]! : PLACES[1 + (i % 4)]!;
  const url = `https://example.com/jobs/${i}`;
  const proof = (claim: string, excerpt: string, extra: Partial<Evidence> = {}): Evidence => ({ claim, excerpt, sourceName: "The vacancy", sourceUrl: url, sourceDate: i % 3 ? day(i % 40) : null, checkedOn: day(0), jurisdiction: countries[0] ?? "GB", ...extra });
  const sponsorship: Sponsorship =
    group === "sponsored"
      ? { status: "explicit", evidence: [proof("The vacancy offers visa sponsorship.", "We are able to sponsor a work visa for the right candidate.")] }
      : group === "excluded"
        ? { status: "none", evidence: [proof("The vacancy does not sponsor.", "Applicants must already have the right to work. We are unable to offer visa sponsorship for this role.")] }
        : group === "unverified" && i % 2
          ? { status: "possible", evidence: [proof("The employer is on an official register of sponsors. That says nothing about this vacancy.", "", { sourceName: "Example register (made up)", sourceUrl: "https://example.com/register" })] }
          : { status: "unknown", evidence: [] };
  const reasons = {
    open_to_you: ["You declared that you are a citizen or permanent resident in Indonesia."],
    sponsored: ["You need sponsorship here, and the vacancy says it is available."],
    unverified: ["You need sponsorship here, and the vacancy does not say whether it is available."],
    excluded: ["You need sponsorship here, and the vacancy rules it out: “We are unable to offer visa sponsorship for this role.”"],
  }[group];
  const id = postingId(i);
  return {
    posting: { id, title: ROLES[i % ROLES.length]!, company: COMPANIES[i % COMPANIES.length]!, location, countries, url, adapter: "greenhouse", postedOn: i % 4 === 3 ? null : day(i % 40), firstSeenAt: daysAgo(3), lastSeenAt: new Date() },
    group,
    sponsorship,
    reasons,
    relevance: Math.max(20, 95 - i),
    relevanceReasons: ["The title is close to “Business analyst”, one of your roles.", "The vacancy asks for no more than 2 years of experience."],
    savedJobId: saved.get(id) ?? null,
  };
}

const source = (i: number, ok: boolean): SourceStatus => ({ adapter: (["greenhouse", "lever", "ashby"] as const)[i % 3]!, board: `example-${i}`, company: `${COMPANIES[i % 3]!.replace(" (made up)", "")} ${i + 1} (made up)`, ok, problem: ok ? null : "The feed did not answer within 10 seconds.", openRoles: ok ? 4 + i : 0, checkedAt: new Date(Date.now() - 20 * 60_000) });

export async function listRecommendations(_user: CurrentUser, filters: RecommendationFilters): Promise<RecommendationPage> {
  if (!inUse()) return NOTHING;
  const state = (await cookies()).get("discover-fixture")?.value ?? "60";
  if (state === "never") return NOTHING;
  const count = state === "partial" ? 12 : Number(state) || 0;
  const sources = Array.from({ length: 9 }, (_, i) => source(i, state !== "failed" && !(state === "partial" && i % 4 === 0)));
  const all = Array.from({ length: count }, (_, i) => make(i, count)).filter(({ posting: p }) => {
    if (dismissed.has(p.id)) return false;
    if (filters.countries.length && !p.countries.some((c) => filters.countries.includes(c))) return false;
    if (filters.days && (!p.postedOn || p.postedOn < day(filters.days))) return false;
    return `${p.title} ${p.company} ${p.location}`.toLowerCase().includes(filters.q.toLowerCase());
  });
  const counts = Object.fromEntries(ORDER.map((g) => [g, all.filter((r) => r.group === g).length])) as RecommendationPage["counts"];
  const shown = all.filter((r) => filters.group === "all" || r.group === filters.group);
  return { items: shown.slice((filters.page - 1) * PAGE_SIZE, filters.page * PAGE_SIZE), total: shown.length, counts, refreshedAt: new Date(Date.now() - 20 * 60_000), sources };
}

export async function savePosting(_userId: string, id: string): Promise<string> {
  refuse();
  if (!saved.has(id)) saved.set(id, crypto.randomUUID());
  return saved.get(id)!;
}
export async function dismissPosting(_userId: string, id: string) {
  refuse();
  dismissed.add(id);
}
export async function undoDismissPosting(_userId: string, id: string) {
  refuse();
  dismissed.delete(id);
}
export async function requestRefresh() {
  refuse();
}
export async function prepareSelection(input: { postingIds: string[]; jobIds: string[]; template: CvTemplate; withCoverLetter: boolean }): Promise<ActionResult<{ batchId: string }>> {
  if (!inUse()) return { ok: false, error: "This is not available yet. Nothing was changed." };
  return input.postingIds.length + input.jobIds.length ? { ok: true, data: { batchId: crypto.randomUUID() } } : { ok: false, error: "Select at least one role." };
}
