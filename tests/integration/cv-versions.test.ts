import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { careerFacts, cvRevisions, cvVersions, db, jobs } from "@/db";
import type { CvContent } from "@/lib/domain/cv";
import { createApplication } from "@/server/applications/core";
import { createVersion, deleteVersion, getRevision, listRevisions, restoreRevision, saveVersion, suggestEdits, type CvUser } from "@/server/cv/core";
import { exportResponse } from "@/server/cv/export";
import { createTailoredCv } from "@/server/cv/tailor";
import { applicationsUsing, getOwnedVersion, listVersions } from "@/server/cv/queries";
import { createTestUser, describeDb } from "./helpers";

describeDb("CV versions", () => {
  let cleanup: (() => Promise<unknown>)[];
  let owner: CvUser;
  let stranger: CvUser;
  let factId: string;
  let strangerFact: string;
  let jobId: string;
  const fact = { kind: "experience", title: "Business Analyst Intern", organization: "PT Maju Jaya", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Supported a review of 40 stores" } as const;

  beforeAll(async () => {
    const users = await Promise.all([createTestUser(), createTestUser()]);
    cleanup = users.map((u) => u.cleanup);
    [owner, stranger] = users.map((u) => ({ id: u.id, timeZone: u.timeZone, fullName: "Zoë Nguyễn", email: "zoe@example.com" })) as [CvUser, CvUser];
    const facts = await db().insert(careerFacts).values([{ ...fact, userId: owner.id }, { ...fact, userId: stranger.id }]).returning();
    factId = facts.find((f) => f.userId === owner.id)!.id;
    strangerFact = facts.find((f) => f.userId === stranger.id)!.id;
    const [job] = await db().insert(jobs).values({ userId: owner.id, source: "manual", dedupeKey: "cv", title: "Analyst", company: "Northgate" }).returning();
    jobId = job!.id;
  });
  afterAll(() => Promise.all(cleanup.map((c) => c())));

  const load = async (id: string) => (await getOwnedVersion(owner.id, id))!;
  const draft = () => createVersion(owner, { name: "Draft", start: "facts", sourceId: null, jobId });
  const save = (v: Awaited<ReturnType<typeof load>>, change: { content?: CvContent; name?: string; jobId?: string | null } = {}) =>
    saveVersion(owner, { id: v.id, name: v.name, jobId: v.jobId, content: v.content, updatedAt: v.updatedAt.toISOString(), ...change });
  const withText = (c: CvContent, text: string, factIds = [factId]): CvContent => {
    const copy = structuredClone(c);
    copy.sections[0]!.entries[0]!.bullets[0] = { id: "b", text, factIds };
    return copy;
  };

  it("starts from facts, copies, and starts blank", async () => {
    const id = await draft();
    const first = await load(id);
    expect(first.content!.sections[0]!.entries[0]).toMatchObject({ heading: fact.title, dates: "Jun 2025 – Aug 2025", factIds: [factId] });
    const copy = await load(await createVersion(owner, { name: "Copy", start: "copy", sourceId: id, jobId: null }));
    expect(copy).toMatchObject({ parentId: id, jobId: null });
    expect((await load(await createVersion(owner, { name: "Blank", start: "blank", sourceId: null, jobId: null }))).content!.fullName).toBe("Zoë Nguyễn");
  });

  it("hides versions, jobs and files of other people", async () => {
    const id = await draft();
    expect(await getOwnedVersion(stranger.id, id)).toBeNull();
    expect((await listVersions(stranger.id)).length).toBe(0);
    await expect(createVersion(stranger, { name: "x", start: "copy", sourceId: id, jobId: null })).rejects.toThrow("no longer exists");
    await expect(createVersion(stranger, { name: "x", start: "blank", sourceId: null, jobId })).rejects.toThrow("job no longer exists");
    await expect(createVersion(stranger, { name: "x", start: "file", sourceId: id, jobId: null })).rejects.toThrow("file no longer exists");
    const v = await load(id);
    await expect(saveVersion(stranger, { id, name: "x", jobId: null, content: v.content, updatedAt: v.updatedAt.toISOString() })).rejects.toThrow("no longer exists");
    await expect(deleteVersion(stranger, id)).rejects.toThrow("no longer exists");
    await expect(suggestEdits(stranger, id, v.content!)).rejects.toThrow("no longer exists");
    expect((await exportResponse(stranger, id, "pdf")).status).toBe(404);
    expect((await exportResponse(owner, "nope", "pdf")).status).toBe(404);
  });

  it("refuses to save over a newer version", async () => {
    const opened = await load(await draft());
    const { updatedAt } = await save(opened, { name: "Mine" });
    await expect(save(opened, { name: "Stale" })).rejects.toThrow("changed somewhere else");
    expect(await load(opened.id)).toMatchObject({ name: "Mine" });
    await save({ ...opened, updatedAt: new Date(updatedAt) }, { name: "Mine again" });
    const same = await load(opened.id);
    const results = await Promise.allSettled([save(same, { name: "A" }), save(same, { name: "B" })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("drops links to facts that belong to someone else", async () => {
    const v = await load(await draft());
    const saved = await save(v, { content: withText(v.content!, "Supported a review", [factId, strangerFact]) });
    expect(saved.content!.sections[0]!.entries[0]!.bullets[0]!.factIds).toEqual([factId]);
    await expect(save({ ...v, updatedAt: new Date(saved.updatedAt) }, { jobId: crypto.randomUUID() })).rejects.toThrow("job no longer exists");
  });

  it("exports a true CV and refuses one that is not", { timeout: 60_000 }, async () => {
    const v = await load(await draft());
    const pdf = await exportResponse(owner, v.id, "pdf");
    expect(pdf.status).toBe(200);
    expect(pdf.headers.get("x-page-count")).toBe("1");
    expect(pdf.headers.get("content-disposition")).toContain("filename*=UTF-8''Zo%C3%AB%20Nguy%E1%BB%85n%20-%20Draft.pdf");
    expect(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString()).toBe("%PDF-");
    expect((await exportResponse(owner, v.id, "docx")).status).toBe(200);
    expect((await exportResponse(owner, v.id, "exe")).status).toBe(400);

    await save(v, { content: withText(v.content!, "Supported a review of 400 stores") });
    const refused = await exportResponse(owner, v.id, "docx");
    expect(refused.status).toBe(422);
    expect((await refused.json()).issues).toMatchObject([{ code: "number_not_in_source", targetId: "b" }]);
  });

  it("stops export when a fact is no longer confirmed", async () => {
    const [temp] = await db().insert(careerFacts).values({ userId: owner.id, kind: "skill", title: "SQL" }).returning();
    const v = await load(await draft());
    expect((await exportResponse(owner, v.id, "docx")).status).toBe(200);
    await db().update(careerFacts).set({ status: "rejected" }).where(eq(careerFacts.id, temp!.id));
    expect((await exportResponse(owner, v.id, "docx")).status).toBe(422);
    await db().delete(careerFacts).where(eq(careerFacts.id, temp!.id));
  });

  it("says AI is not set up instead of making something up", async () => {
    const v = await load(await draft());
    expect(await suggestEdits(owner, v.id, v.content!)).toMatchObject({ status: "unconfigured" });
  });

  it("shows which applications use a version, and lets go of them on delete", async () => {
    const id = await draft();
    const applicationId = await createApplication(owner.id, { company: "Northgate", roleTitle: "Analyst" });
    const { applications } = await import("@/db");
    await db().update(applications).set({ cvVersionId: id }).where(eq(applications.id, applicationId));
    expect(await applicationsUsing(owner.id, id)).toMatchObject([{ id: applicationId, company: "Northgate" }]);
    expect(await applicationsUsing(stranger.id, id)).toEqual([]);
    await deleteVersion(owner, id);
    expect(await db().select().from(cvVersions).where(eq(cvVersions.id, id))).toEqual([]);
    expect(await db().select({ cv: applications.cvVersionId }).from(applications).where(eq(applications.id, applicationId))).toEqual([{ cv: null }]);
  });

  it("keeps every save, and restores an earlier one as a new one", async () => {
    const id = await draft();
    const v = await load(id);
    const saved = await saveVersion(owner, { id, name: v.name, jobId: v.jobId, template: "one_page", content: withText(v.content!, "Supported a review"), updatedAt: v.updatedAt.toISOString() });
    expect(saved.template).toBe("one_page");
    const history = await listRevisions(owner.id, id);
    expect(history.map((r) => [r.reason, r.template])).toEqual([["Saved", "one_page"], ["Made from your confirmed facts", "standard"]]);

    const first = history[1]!;
    await expect(restoreRevision(owner, { id, revisionId: first.id, updatedAt: v.updatedAt.toISOString() })).rejects.toThrow("changed somewhere else");
    expect(await listRevisions(owner.id, id)).toHaveLength(2);
    const restored = await restoreRevision(owner, { id, revisionId: first.id, updatedAt: saved.updatedAt });
    expect(restored.content).toEqual(v.content);
    expect(await load(id)).toMatchObject({ template: "standard", content: v.content });
    expect((await listRevisions(owner.id, id)).map((r) => r.reason)).toEqual([`Restored from ${first.createdAt.toISOString()}`, "Saved", "Made from your confirmed facts"]);

    expect(await listRevisions(stranger.id, id)).toEqual([]);
    await expect(getRevision(stranger, id, first.id)).rejects.toThrow("no longer exists");
    await expect(restoreRevision(stranger, { id, revisionId: first.id, updatedAt: restored.updatedAt })).rejects.toThrow("no longer exists");
    const other = await draft();
    await expect(getRevision(owner, other, first.id)).rejects.toThrow("no longer exists");
  });

  it("keeps the state a version had before there was a history", async () => {
    const id = await draft();
    await db().delete(cvRevisions).where(eq(cvRevisions.cvVersionId, id));
    const v = await load(id);
    await save(v, { content: withText(v.content!, "Supported a review") });
    const history = await listRevisions(owner.id, id);
    expect(history.map((r) => r.reason)).toEqual(["Saved", "Before the history began"]);
    expect((await getRevision(owner, id, history[1]!.id)).content).toEqual(v.content);
  });

  it("tailors a CV for a job with its template, its history and a page count", async () => {
    const made = await createTailoredCv(owner, { jobId, name: "For Northgate", template: "one_page" });
    expect(made).toMatchObject({ pageCount: 1, engine: "rules" });
    expect(made.issues.filter((i) => i.level === "block")).toEqual([]);
    expect(await load(made.cvVersionId)).toMatchObject({ name: "For Northgate", template: "one_page", jobId });
    expect((await listRevisions(owner.id, made.cvVersionId)).map((r) => r.reason)).toEqual(["Tailored for Analyst at Northgate"]);
    const pdf = await exportResponse(owner, made.cvVersionId, "pdf");
    expect([pdf.status, pdf.headers.get("x-page-count")]).toEqual([200, "1"]);
    await expect(createTailoredCv(stranger, { jobId, name: "x", template: "one_page" })).rejects.toThrow("job no longer exists");
  });

  it("takes only wording that passes the check when AI answers, and keeps the rules result when it fails", async () => {
    const ai = await import("@/lib/ai");
    const answer = vi.spyOn(ai, "runAI");
    const reply = (text: string) =>
      answer.mockImplementationOnce(async (_user, _feature, call) => {
        const fake = { suggestCvEdits: async (input: { bullets: { id: string; factIds: string[] }[] }) => ({ edits: [{ bulletId: input.bullets[0]!.id, text, factIds: input.bullets[0]!.factIds, reason: "Shorter" }] }) };
        return { status: "ok", model: "test", data: await call(fake as never) };
      });
    const text = async (id: string) => (await load(id)).content!.sections[0]!.entries[0]!.bullets[0]!.text;
    const run = () => createTailoredCv(owner, { jobId, name: "AI", template: "one_page" });

    reply("Supported the review of 40 stores");
    const good = await run();
    expect(good.engine).toBe("ai");
    expect(await text(good.cvVersionId)).toBe("Supported the review of **40** stores");
    for (const bad of ["Supported a review of 400 stores", "Led a review of 40 stores"]) {
      reply(bad);
      const kept = await run();
      expect(kept.engine).toBe("rules");
      expect(await text(kept.cvVersionId)).toBe("Supported a review of **40** stores");
    }
    answer.mockResolvedValueOnce({ status: "failed", reason: "timeout", message: "" });
    expect((await run()).engine).toBe("rules");
    answer.mockRestore();
  });
});
