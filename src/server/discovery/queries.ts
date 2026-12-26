import "server-only";
import { and, arrayOverlaps, desc, eq, gte, ilike, isNull, or, sql } from "drizzle-orm";
import { BOARDS } from "@/content/sources/boards";
import { db, dismissedPostings, jobs, postings, sourceChecks } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { PAGE_SIZE } from "@/lib/discovery/page";
import { GROUP_ORDER, rankPosting, type Seeker } from "@/lib/discovery/rank";
import type { Recommendation, RecommendationFilters, RecommendationGroup, RecommendationPage, SourceStatus } from "@/lib/domain/discovery";
import type { JobRequirements } from "@/lib/domain/fit";
import { listConfirmedFacts } from "@/server/facts/queries";

/** A vacancy that no reading has confirmed for this long may be gone, so it is not recommended. */
const UNCONFIRMED_DAYS = 21;

const sectors = new Map(BOARDS.map((b) => [`${b.adapter}/${b.board}`, b.sector]));

/** Where each board stands, including the ones not read yet. */
export async function listSources(): Promise<SourceStatus[]> {
  const checks = new Map((await db().select().from(sourceChecks)).map((c) => [`${c.adapter}/${c.board}`, c]));
  return BOARDS.map(({ adapter, board, company }) => {
    const check = checks.get(`${adapter}/${board}`);
    return check
      ? { adapter, board, company, ok: check.ok, problem: check.problem, openRoles: check.openRoles, checkedAt: check.checkedAt }
      : { adapter, board, company, ok: false, problem: "Not read yet.", openRoles: 0, checkedAt: null };
  });
}

function seeker({ profile }: CurrentUser, facts: Seeker["facts"]): Seeker {
  const { targetRoles, targetIndustries, targetLocations, targetCountries, nationality, workAuthorizations, languages, graduationMonth, experienceYears } = profile;
  return { targetRoles, targetIndustries, targetLocations, targetCountries, nationality, workAuthorizations, languages, graduationMonth, experienceYears, facts };
}

export async function listRecommendations(user: CurrentUser, filters: RecommendationFilters): Promise<RecommendationPage> {
  const words = filters.q.trim().slice(0, 100).split(/\s+/).filter(Boolean).map((w) => `%${w.replace(/[\\%_]/g, "\\$&")}%`);
  /** When the feed gives no date, the day the app first saw it is the best known one. */
  const since = sql<string>`coalesce(${postings.postedOn}, ${postings.firstSeenAt}::date)`;
  const where = and(
    isNull(postings.closedAt),
    gte(postings.lastSeenAt, new Date(Date.now() - UNCONFIRMED_DAYS * 86_400_000)),
    filters.countries.length ? arrayOverlaps(postings.countries, filters.countries) : undefined,
    filters.days === null ? undefined : sql`${since} >= current_date - ${Math.max(0, Math.floor(filters.days))}::int`,
    ...words.map((w) => or(ilike(postings.title, w), ilike(postings.company, w), ilike(postings.location, w))),
  );
  const [rows, facts, saved, dismissed, sources] = await Promise.all([
    db()
      .select({
        id: postings.id,
        title: postings.title,
        company: postings.company,
        location: postings.location,
        countries: postings.countries,
        url: postings.url,
        adapter: postings.adapter,
        board: postings.board,
        department: postings.department,
        postedOn: postings.postedOn,
        firstSeenAt: postings.firstSeenAt,
        lastSeenAt: postings.lastSeenAt,
        sponsorship: postings.sponsorship,
        dedupeKey: postings.dedupeKey,
        // The words behind each skill are most of this column and are not needed here.
        requirements: sql<Omit<JobRequirements, "skills"> | null>`${postings.requirements} - 'skills'`,
        skills: sql<string[] | null>`jsonb_path_query_array(${postings.requirements}, '$.skills[*].text')`,
      })
      .from(postings)
      .where(where)
      .orderBy(desc(since), postings.id),
    listConfirmedFacts(user.id),
    db().select({ jobId: jobs.id, key: postings.dedupeKey }).from(jobs).innerJoin(postings, eq(postings.id, jobs.postingId)).where(eq(jobs.userId, user.id)),
    db().select({ key: postings.dedupeKey }).from(dismissedPostings).innerJoin(postings, eq(postings.id, dismissedPostings.postingId)).where(eq(dismissedPostings.userId, user.id)),
    listSources(),
  ]);

  const person = seeker(user, facts);
  const savedAs = new Map(saved.map((s) => [s.key, s.jobId]));
  const seen = new Set(dismissed.map((d) => d.key));
  const all: Recommendation[] = [];
  for (const { board, department, sponsorship, dedupeKey, requirements, skills, ...posting } of rows) {
    // Newest first, so the copy that stays is the most recent one.
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const ranking = rankPosting({ title: posting.title, department, countries: posting.countries, sector: sectors.get(`${posting.adapter}/${board}`) ?? null, sponsorship, requirements, skills: skills ?? [] }, person);
    all.push({ posting, ...ranking, savedJobId: savedAs.get(dedupeKey) ?? null });
  }

  const counts: Record<RecommendationGroup, number> = { open_to_you: 0, sponsored: 0, unverified: 0, excluded: 0 };
  for (const r of all) counts[r.group]++;
  // The sort is stable, so the newest stays first among equals.
  const list = all
    .filter((r) => filters.group === "all" || r.group === filters.group)
    .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || (b.relevance ?? -1) - (a.relevance ?? -1));
  const start = (Math.max(1, Math.floor(filters.page) || 1) - 1) * PAGE_SIZE;
  const refreshedAt = sources.reduce<Date | null>((max, s) => (s.checkedAt && (!max || s.checkedAt > max) ? s.checkedAt : max), null);
  return { items: list.slice(start, start + PAGE_SIZE), total: list.length, counts, refreshedAt, sources };
}
