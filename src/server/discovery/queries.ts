import "server-only";
import { and, arrayOverlaps, desc, eq, exists, gte, ilike, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { BOARDS } from "@/content/sources/boards";
import { CAREER_SITES } from "@/content/sources/careers";
import { db, dismissedPostings, jobs, postings } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import { todayIn } from "@/lib/dates";
import { toCountryCode } from "@/lib/discovery/countries";
import { graduationFit } from "@/lib/discovery/graduation";
import { companySpellings, titleWithoutPlace } from "@/lib/discovery/identity";
import { PAGE_SIZE, PREVIEW } from "@/lib/discovery/page";
import { GROUP_ORDER, outOfReach, placeInGroup, rankPosting, relevanceOf, type RankedPosting, type Seeker } from "@/lib/discovery/rank";
import { sameText } from "@/lib/discovery/text-key";
import type { Sector, StoredRequirements } from "@/lib/discovery/types";
import type { Recommendation, RecommendationFilters, RecommendationGroup, RecommendationPage, SourceAdapter, TextKind, Verification } from "@/lib/domain/discovery";
import { SPONSORSHIP_STATUSES, sponsorshipClass, type SponsorshipStatus } from "@/lib/domain/mobility";
import { listConfirmedFacts } from "@/server/facts/queries";
import { isLeader } from "./consolidate";
import { readStatus } from "./search/platforms";

/** Some employers leave a posting up for years. It is still listed, but it comes last and says so. */
const OLD_DAYS = 365;
const OLD_NOTE = "It was posted over a year ago. The employer still lists it, but check that it is really open.";
const GONE_NOTE = "The employer’s own page for it is no longer open, so it may have closed.";

/** A vacancy that no reading has confirmed for this long may be gone, so it is not recommended. */
const UNCONFIRMED_DAYS = 21;

const sectors = new Map([...BOARDS, ...CAREER_SITES].map((b) => [`${b.adapter}/${b.board}`, b.sector]));
const sectorOf = (p: { adapter: string; board: string }): Sector | null => sectors.get(`${p.adapter}/${p.board}`) ?? null;

export const listSources = async () => (await readStatus(new Date(Date.now() - UNCONFIRMED_DAYS * 86_400_000))).sources;

/** One role an employer lists once for each city is one line for the person, but only when the texts say the same too: employers also give different roles one title. */
const roleOf = (p: { title: string; company: string; location: string | null; countries: string[] }) => [p.company, titleWithoutPlace(p.title, p.location), p.countries.length > 1 ? [...p.countries].sort().join() : (p.countries[0] ?? "")].join("\n").toLowerCase();

function seeker({ profile }: CurrentUser, facts: Seeker["facts"]): Seeker {
  const { targetRoles, targetIndustries, targetLocations, targetCountries, nationality, workAuthorizations, languages, graduationMonth, experienceYears } = profile;
  return { targetRoles, targetIndustries, targetLocations, targetCountries, nationality, workAuthorizations, languages, graduationMonth, experienceYears, facts };
}

/** "EY" as typed is a whole word. Looked for inside words it would also find Kearney. */
const SHORT = 3;

const member = alias(postings, "member");
const like = (text: string) => `%${text.replace(/[\\%_]/g, "\\$&")}%`;
const wordsOf = (text: string) => text.trim().slice(0, 100).split(/\s+/).filter(Boolean);
/** This record or an open one it stands for. */
const inVacancy = (test: (t: typeof postings | typeof member) => SQL | undefined) =>
  or(
    test(postings),
    exists(
      db()
        .select({ one: sql`1` })
        .from(member)
        .where(and(eq(member.duplicateOf, postings.id), isNull(member.closedAt), test(member))),
    ),
  );

/** When the source gives no date, the day the app first saw it is the best known one. */
const since = sql<string>`coalesce(${postings.postedOn}, ${postings.firstSeenAt}::date)`;

function matching(filters: RecommendationFilters, today: string): SQL | undefined {
  const { company, place } = filters;
  const country = place.trim() ? toCountryCode(place) : null;
  const statuses = SPONSORSHIP_STATUSES.filter((s) => filters.sponsorship.includes(sponsorshipClass(s)));
  return and(
    isLeader,
    gte(postings.lastSeenAt, new Date(Date.now() - UNCONFIRMED_DAYS * 86_400_000)),
    or(isNull(postings.deadline), gte(postings.deadline, today)),
    filters.countries.length ? arrayOverlaps(postings.countries, filters.countries) : undefined,
    filters.days === null ? undefined : sql`${since} >= current_date - ${Math.max(0, Math.floor(filters.days))}::int`,
    ...wordsOf(filters.q).map((w) => or(ilike(postings.title, like(w)), ilike(postings.department, like(w)))),
    company.trim() ? inVacancy((t) => or(...companySpellings(company.slice(0, 100)).map((name) => (name.length > SHORT ? ilike(t.company, like(name)) : sql`${t.company} ~* ${`\\m${name.replace(/[^\p{L}\p{N} ]/gu, ".")}\\M`}`)))) : undefined,
    // Search results often name the city in the title and nowhere else.
    country ? arrayOverlaps(postings.countries, [country]) : place.trim() ? inVacancy((t) => and(...wordsOf(place).map((w) => or(ilike(t.location, like(w)), ilike(t.title, like(w)))))) : undefined,
    filters.platforms.length ? inVacancy((t) => inArray(t.platform, filters.platforms)) : undefined,
    filters.sponsorship.length ? sql`${postings.sponsorship}->>'status' = any(${sql.param(statuses)}::text[])` : undefined,
  );
}

/** Only what decides the group, the fit and the order. The rest is read for the few vacancies that are shown. */
type Light = [
  id: string, title: string, company: string, location: string | null, countries: string[], department: string | null, adapter: SourceAdapter, board: string, postedOn: string | null, textKind: TextKind, verification: Verification,
  status: SponsorshipStatus, claims: string[] | null, years: StoredRequirements["minYears"], graduation: StoredRequirements["graduation"], languages: string[] | null, languageTexts: string[] | null, skills: string[] | null, textKey: string | null,
];
async function readLight(where: SQL | undefined): Promise<Light[]> {
  const { sponsorship: s, requirements: r } = postings;
  // One value for the whole list: thousands of rows with their own types take the driver longer than everything after it.
  const fields = sql`json_build_array(
    ${postings.id}, ${postings.title}, ${postings.company}, ${postings.location}, ${postings.countries}, ${postings.department}, ${postings.adapter}, ${postings.board}, ${postings.postedOn}, ${postings.textKind}, ${postings.verification},
    ${s}->>'status', case when ${s}->>'status' in ('none', 'authorization_required') then jsonb_path_query_array(${s}, '$.evidence[*].claim') end,
    nullif(${r}->'minYears', 'null'), nullif(${r}->'graduation', 'null'),
    case when jsonb_array_length(coalesce(${r}->'languages', '[]')) > 0 then jsonb_path_query_array(${r}, '$.languages[*].language') end,
    case when jsonb_array_length(coalesce(${r}->'languages', '[]')) > 0 then jsonb_path_query_array(${r}, '$.languages[*].text') end,
    case when jsonb_array_length(coalesce(${r}->'skills', '[]')) > 0 then jsonb_path_query_array(${r}, '$.skills[*].text') end,
    ${r}->>'textKey')`;
  const [row] = await db()
    .select({ list: sql<Light[] | null>`json_agg(${fields} order by ${since} desc, ${postings.id})` })
    .from(postings)
    .where(where);
  return row?.list ?? [];
}

const NOTHING = { jurisdiction: "", sourceName: "", sourceUrl: "", sourceDate: null, checkedOn: "", excerpt: "" };
type Item = { id: string; ids: string[]; textKey: string | null; savedJobId: string | null; group: RecommendationGroup; relevance: number | null; last: number; verified: boolean };

export async function listRecommendations(user: CurrentUser, filters: RecommendationFilters): Promise<RecommendationPage> {
  const today = todayIn(user.profile.timeZone);
  const vacancyOf = sql<string>`coalesce(${postings.duplicateOf}, ${postings.id})`;
  const role = { title: postings.title, company: postings.company, location: postings.location, countries: postings.countries, textKey: sql<string | null>`${postings.requirements}->>'textKey'` };
  const [rows, facts, saved, dismissed, status] = await Promise.all([
    readLight(matching(filters, today)),
    listConfirmedFacts(user.id),
    db().select({ jobId: jobs.id, vacancy: vacancyOf, ...role }).from(jobs).innerJoin(postings, eq(postings.id, jobs.postingId)).where(eq(jobs.userId, user.id)),
    db().select({ vacancy: vacancyOf, ...role }).from(dismissedPostings).innerJoin(postings, eq(postings.id, dismissedPostings.postingId)).where(eq(dismissedPostings.userId, user.id)),
    readStatus(new Date(Date.now() - UNCONFIRMED_DAYS * 86_400_000)),
  ]);

  const oldest = new Date(Date.now() - OLD_DAYS * 86_400_000).toISOString().slice(0, 10);
  const isOld = (postedOn: string | null) => postedOn !== null && postedOn < oldest;
  const person = seeker(user, facts);
  // A mark holds for the vacancy, whichever of its records it was made on, and for the same role in another city.
  const mark = <T extends (typeof dismissed)[number]>(marks: T[]) => {
    const byVacancy = new Map(marks.map((m) => [m.vacancy, m]));
    const byRole = Map.groupBy(marks, roleOf);
    return (id: string, role: string, textKey: string | null) => byVacancy.get(id) ?? byRole.get(role)?.find((m) => sameText(m.textKey, textKey));
  };
  const savedAs = mark(saved);
  const hidden = mark(dismissed);

  const groups = new Map<string, RecommendationGroup>();
  const shown: Item[] = [];
  const byRole = new Map<string, Item[]>();
  for (const [id, title, company, location, countries, department, adapter, board, postedOn, textKind, verification, sponsorship, claims, minYears, graduation, languages, languageTexts, skills, textKey] of rows) {
    const key = roleOf({ title, company, location, countries });
    if (hidden(id, key, textKey)) continue;
    // Newest first, so the copy that stays is the most recent one. It links to the others.
    const same = byRole.get(key)?.find((item) => sameText(item.textKey, textKey));
    if (same) {
      same.ids.push(id);
      continue;
    }
    const requirements = { minYears, graduation, languages: (languages ?? []).map((language, i) => ({ language, text: languageTexts?.[i] ?? language, quote: "" })) } as unknown as StoredRequirements;
    if (filters.graduation === "fits" && graduationFit({ title, textKind, requirements }, person.graduationMonth, today).verdict === "does_not_fit") continue;
    const posting: RankedPosting = { title, department, countries, sector: sectorOf({ adapter, board }), sponsorship: { status: sponsorship, evidence: (claims ?? [""]).map((claim) => ({ ...NOTHING, claim })) }, requirements, skills: skills ?? [], textKind };
    // Thousands of vacancies share a few hundred combinations of what decides the group.
    const kind = `${countries.join()}|${sponsorship}|${claims?.join("|") ?? ""}|${minYears?.text ?? ""}|${minYears?.years ?? ""}|${graduation?.text ?? ""}|${textKind}`;
    let group = groups.get(kind);
    if (!group) groups.set(kind, (group = placeInGroup(posting, person).group));
    const last = isOld(postedOn) || (textKind === "snippet" && outOfReach(posting, person)) ? 1 : 0;
    const item: Item = { id, ids: [id], textKey, savedJobId: savedAs(id, key, textKey)?.jobId ?? null, group, relevance: relevanceOf(posting, person, true).relevance, last, verified: verification === "verified" };
    shown.push(item);
    byRole.set(key, [...(byRole.get(key) ?? []), item]);
  }

  const counts: Record<RecommendationGroup, number> = { open_to_you: 0, sponsored: 0, unverified: 0, excluded: 0 };
  for (const item of shown) counts[item.group]++;
  const order = new Map(GROUP_ORDER.map((g, i) => [g, i]));
  const byFit = (a: Item, b: Item) => a.last - b.last || (b.relevance ?? -1) - (a.relevance ?? -1) || Number(b.verified) - Number(a.verified);
  // The sort is stable, so the newest stays first among equals.
  const list = shown.filter((r) => filters.group === "all" || r.group === filters.group).sort((a, b) => order.get(a.group)! - order.get(b.group)! || (filters.sort === "newest" ? 0 : byFit(a, b)));
  const start = (Math.max(1, Math.floor(filters.page) || 1) - 1) * PAGE_SIZE;
  // Without a group chosen, the best of each. Choosing one shows all of it, page by page.
  const chosen = filters.group === "all" ? GROUP_ORDER.flatMap((g) => list.filter((r) => r.group === g).slice(0, PREVIEW)) : list.slice(start, start + PAGE_SIZE);
  const items = await describe(chosen, person, today, isOld);
  return { items, total: list.length, counts, ...status };
}

/** The whole record of each vacancy on the page, with its reasons and the other places it is published. */
async function describe(chosen: Item[], person: Seeker, today: string, isOld: (postedOn: string | null) => boolean): Promise<Recommendation[]> {
  if (!chosen.length) return [];
  const { id, title, company, location, countries, url, adapter, platform, via, applyUrl, employmentType, textKind, verification, verifiedAt, deadline, postedOn, firstSeenAt, lastSeenAt } = postings;
  const all = chosen.flatMap((c) => c.ids);
  const elsewhere = chosen.flatMap((c) => c.ids.slice(1));
  const [rows, others, cities] = await Promise.all([
    db()
      .select({
        posting: { id, title, company, location, countries, url, adapter, platform, via, applyUrl, employmentType, textKind, verification, verifiedAt, deadline, postedOn, firstSeenAt, lastSeenAt },
        board: postings.board,
        department: postings.department,
        sponsorship: postings.sponsorship,
        // The words behind each skill are most of this column and are not needed here.
        requirements: sql<Omit<StoredRequirements, "skills"> | null>`${postings.requirements} - 'skills'`,
        skills: sql<string[] | null>`jsonb_path_query_array(${postings.requirements}, '$.skills[*].text')`,
      })
      .from(postings)
      .where(inArray(id, chosen.map((c) => c.id))),
    db()
      .select({ leader: postings.duplicateOf, platform, url, lastSeenAt, closedAt: postings.closedAt, verification })
      .from(postings)
      .where(inArray(postings.duplicateOf, all))
      .orderBy(desc(lastSeenAt)),
    elsewhere.length ? db().select({ id, location, url, applyUrl }).from(postings).where(inArray(id, elsewhere)) : [],
  ]);
  const byId = new Map(rows.map((r) => [r.posting.id, r]));
  const recent = new Date(Date.now() - UNCONFIRMED_DAYS * 86_400_000);
  return chosen.flatMap((item) => {
    const row = byId.get(item.id);
    if (!row) return [];
    const { posting, requirements, department, sponsorship, skills } = row;
    const ranking = rankPosting({ title: posting.title, department, countries: posting.countries, sector: sectorOf({ adapter: posting.adapter, board: row.board }), sponsorship, requirements, skills: skills ?? [], textKind: posting.textKind }, person);
    if (isOld(posting.postedOn)) ranking.reasons.push(OLD_NOTE);
    const mine = others.filter((o) => o.leader && item.ids.includes(o.leader));
    if (posting.verification === "unverified" && mine.some((o) => o.closedAt && o.verification === "verified")) ranking.reasons.push(GONE_NOTE);
    const alsoOn: Recommendation["alsoOn"] = [];
    for (const o of mine) {
      if (o.closedAt || o.lastSeenAt < recent || o.platform === posting.platform || alsoOn.some((a) => a.platform === o.platform)) continue;
      alsoOn.push({ platform: o.platform, url: o.url, lastSeenAt: o.lastSeenAt });
    }
    return [{
      posting: { ...posting, title: item.ids.length > 1 ? titleWithoutPlace(posting.title, posting.location) : posting.title, location: posting.location },
      alsoOn,
      otherPlaces: item.ids.slice(1).flatMap((other) => cities.filter((c) => c.id === other).map((c) => ({ place: c.location, url: c.applyUrl ?? c.url }))),
      graduation: graduationFit({ title: posting.title, textKind: posting.textKind, requirements }, person.graduationMonth, today),
      ...ranking,
      savedJobId: item.savedJobId,
    }];
  });
}
