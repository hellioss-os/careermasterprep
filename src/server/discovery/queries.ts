import "server-only";
import { and, arrayOverlaps, desc, eq, gte, ilike, isNull, or, sql } from "drizzle-orm";
import { BOARDS } from "@/content/sources/boards";
import { db, dismissedPostings, jobs, postings, sourceChecks } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { PAGE_SIZE, PREVIEW } from "@/lib/discovery/page";
import { GROUP_ORDER, rankPosting, type Seeker } from "@/lib/discovery/rank";
import type { StoredRequirements } from "@/lib/discovery/types";
import type { Recommendation, RecommendationFilters, RecommendationGroup, RecommendationPage, SourceStatus } from "@/lib/domain/discovery";
import { listConfirmedFacts } from "@/server/facts/queries";

/** Some employers leave a posting up for years. It is still listed, but it comes last and says so. */
const OLD_DAYS = 365;
const OLD_NOTE = "It was posted over a year ago. The employer still lists it, but check that it is really open.";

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

/** One role an employer lists once for each city, or on two boards, is one line for the person. */
const roleOf = (p: { title: string; company: string; countries: string[] }) => [p.company, p.title, [...p.countries].sort().join()].join("\n").toLowerCase();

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
        platform: postings.platform,
        via: postings.via,
        applyUrl: postings.applyUrl,
        employmentType: postings.employmentType,
        textKind: postings.textKind,
        verification: postings.verification,
        verifiedAt: postings.verifiedAt,
        deadline: postings.deadline,
        board: postings.board,
        department: postings.department,
        postedOn: postings.postedOn,
        firstSeenAt: postings.firstSeenAt,
        lastSeenAt: postings.lastSeenAt,
        sponsorship: postings.sponsorship,
        // The words behind each skill are most of this column and are not needed here.
        requirements: sql<Omit<StoredRequirements, "skills"> | null>`${postings.requirements} - 'skills'`,
        skills: sql<string[] | null>`jsonb_path_query_array(${postings.requirements}, '$.skills[*].text')`,
      })
      .from(postings)
      .where(where)
      .orderBy(desc(since), postings.id),
    listConfirmedFacts(user.id),
    db().select({ jobId: jobs.id, title: postings.title, company: postings.company, countries: postings.countries }).from(jobs).innerJoin(postings, eq(postings.id, jobs.postingId)).where(eq(jobs.userId, user.id)),
    db().select({ title: postings.title, company: postings.company, countries: postings.countries }).from(dismissedPostings).innerJoin(postings, eq(postings.id, dismissedPostings.postingId)).where(eq(dismissedPostings.userId, user.id)),
    listSources(),
  ]);

  const oldest = new Date(Date.now() - OLD_DAYS * 86_400_000).toISOString().slice(0, 10);
  const isOld = (postedOn: string | null) => postedOn !== null && postedOn < oldest;
  const person = seeker(user, facts);
  const savedAs = new Map(saved.map((s) => [roleOf(s), s.jobId]));
  const hidden = new Set(dismissed.map(roleOf));
  const shown = new Map<string, Recommendation>();
  const all: Recommendation[] = [];
  for (const { board, department, sponsorship, requirements, skills, ...posting } of rows) {
    const role = roleOf(posting);
    if (hidden.has(role)) continue;
    // Newest first, so the copy that stays is the most recent one. It names the places of the others.
    const same = shown.get(role);
    if (same) {
      const places = new Set([...(same.posting.location ?? "").split("; "), ...(posting.location ?? "").split("; ")].filter(Boolean));
      same.posting.location = [...places].join("; ") || null;
      continue;
    }
    const ranking = rankPosting({ title: posting.title, department, countries: posting.countries, sector: sectors.get(`${posting.adapter}/${board}`) ?? null, sponsorship, requirements, skills: skills ?? [] }, person);
    if (isOld(posting.postedOn)) ranking.reasons.push(OLD_NOTE);
    const item: Recommendation = { posting, alsoOn: [], graduation: { verdict: "not_stated", quote: null }, ...ranking, savedJobId: savedAs.get(role) ?? null };
    shown.set(role, item);
    all.push(item);
  }

  const counts: Record<RecommendationGroup, number> = { open_to_you: 0, sponsored: 0, unverified: 0, excluded: 0 };
  for (const r of all) counts[r.group]++;
  // The sort is stable, so the newest stays first among equals.
  const list = all
    .filter((r) => filters.group === "all" || r.group === filters.group)
    .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || Number(isOld(a.posting.postedOn)) - Number(isOld(b.posting.postedOn)) || (b.relevance ?? -1) - (a.relevance ?? -1));
  const start = (Math.max(1, Math.floor(filters.page) || 1) - 1) * PAGE_SIZE;
  const refreshedAt = sources.reduce<Date | null>((max, s) => (s.checkedAt && (!max || s.checkedAt > max) ? s.checkedAt : max), null);
  // Without a group chosen, the best of each. Choosing one shows all of it, page by page.
  const items = filters.group === "all" ? GROUP_ORDER.flatMap((g) => list.filter((r) => r.group === g).slice(0, PREVIEW)) : list.slice(start, start + PAGE_SIZE);
  return { items, total: list.length, counts, refreshedAt, sources, platforms: [] };
}
