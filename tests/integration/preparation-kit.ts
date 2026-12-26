import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, vi } from "vitest";
import { applications, careerFacts, cvVersions, db, jobs, profiles } from "@/db";
import type { CurrentUser } from "@/lib/auth/user";
import * as core from "@/server/preparation/core";
import { getBatch, loadPreparations } from "@/server/preparation/queries";
import { selectionSchema } from "@/server/preparation/schemas";
import { prepareNext } from "@/server/preparation/work";
import { createTestUser } from "./helpers";

type Person = CurrentUser & { timeZone: string };

/** Read them inside a test: `owner` is a new person each time. */
export let owner: Person;
export let stranger: Person;

const cleanups: (() => PromiseLike<unknown>)[] = [];
const person = async (): Promise<Person> => {
  const made = await createTestUser();
  cleanups.push(made.cleanup);
  const [profile] = await db().select().from(profiles).where(eq(profiles.userId, made.id));
  await db().insert(careerFacts).values({ userId: made.id, kind: "experience", title: "Research intern", organization: "Lintas Advisory", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Interviewed 14 shop owners." });
  return { id: made.id, email: "test@example.com", profile: profile!, timeZone: made.timeZone };
};

/** Call it first inside `describeDb`. */
export function freshPeople() {
  beforeAll(async () => {
    stranger = await person();
  });
  beforeEach(async () => {
    owner = await person();
    vi.restoreAllMocks();
  });
  afterAll(() => Promise.all(cleanups.map((c) => c())));
}

let n = 0;
export const job = async (over: Partial<typeof jobs.$inferInsert> = {}, userId = owner.id) =>
  (await db().insert(jobs).values({ userId, source: "manual", dedupeKey: `k${n++}`, title: `Analyst ${n}`, company: `Firm ${n}`, url: "https://example.com/apply", ...over }).returning())[0]!.id;
export const choose = (jobIds: string[], over: object = {}) => selectionSchema.parse({ postingIds: [], jobIds, template: "one_page", withCoverLetter: false, ...over });
export const start = async (jobIds: string[], over: object = {}) => core.createBatch(owner, choose(jobIds, over));
export const runAll = async (batchId: string) => {
  for (let i = 0; i < 25; i++) if ((await prepareNext(owner, batchId)).state !== "worked") return;
};
export const rowsOf = async (batchId: string) => (await getBatch(owner.id, batchId))!.rows;
export const cvs = () => db().select().from(cvVersions).where(eq(cvVersions.userId, owner.id));
export const apps = () => db().select().from(applications).where(eq(applications.userId, owner.id));
export const prepared = async () => {
  const batchId = await start([await job()]);
  await runAll(batchId);
  const [row] = await rowsOf(batchId);
  return { batchId, id: row!.id, applicationId: row!.application!.id, cvId: row!.cv!.id };
};
export const statusOf = async (id: string) => (await loadPreparations(owner.id, { id }))[0]!.status;
