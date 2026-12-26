import { eq } from "drizzle-orm";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { careerFacts, db, profiles } from "@/db";
import type { AIResult } from "@/lib/ai";
import type { JobAnalysis } from "@/lib/ai/types";
import { newJobSchema } from "@/lib/jobs/schema";
import { assessWithAI, createJob, type Person } from "@/server/jobs/core";
import { getJobDetail } from "@/server/jobs/queries";
import { createTestUser, describeDb } from "./helpers";

// Stands in for a provider: there is no key, so no model has answered in these tests.
const runAI = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai", () => ({ runAI }));

describeDb("jobs, asking AI", () => {
  let user: Awaited<ReturnType<typeof createTestUser>>;
  let person: Person;
  let jobId: string;
  let factId: string;
  beforeEach(async () => {
    await user?.cleanup();
    user = await createTestUser();
    const [profile] = await db().update(profiles).set({ workAuthorizations: [{ country: "Singapore", status: "needs_sponsorship" }] }).where(eq(profiles.userId, user.id)).returning();
    person = { id: user.id, profile: profile! };
    const [fact] = await db().insert(careerFacts).values({ userId: user.id, kind: "experience", title: "Intern", detail: "Used Excel" }).returning();
    factId = fact!.id;
    const base = { title: "Analyst", company: "", location: "", employmentType: "", salary: "", postedOn: "", deadline: "", url: "" };
    jobId = (await createJob(person, newJobSchema.parse({ ...base, source: "text", description: "Excel needed. Singapore Citizens and PRs only." }))).id;
  });
  afterAll(() => user.cleanup());

  it("keeps the rules' eligibility and drops scores without the person's own facts", async () => {
    const evidence = (id: string | null) => [{ factId: id, factText: "Used Excel", jobQuote: "Excel needed." }];
    const requirements: JobAnalysis["requirements"] = { skills: [], languages: [], degree: null, graduation: null, minYears: null, workAuthorization: null, sponsorship: null };
    const answer: AIResult<JobAnalysis> = {
      status: "ok",
      model: "stand-in",
      data: {
        requirements,
        dimensions: [
          { key: "analytical", score: 60, evidence: evidence(factId), gaps: [] },
          { key: "leadership", score: 100, evidence: evidence(crypto.randomUUID()), gaps: [] },
          { key: "career", score: 100, evidence: evidence(null), gaps: [] },
        ],
      },
    };
    runAI.mockResolvedValue(answer);
    await assessWithAI(person, jobId);
    const fit = (await getJobDetail(person.id, jobId))?.fit;
    expect(fit).toMatchObject({ engine: "ai", model: "stand-in", score: 60, coverage: 30 });
    expect(fit?.dimensions.map((d) => d.score)).toEqual([60, null, null, null, null]);
    expect(fit?.gates.find((g) => g.key === "work_authorization")?.verdict).toBe("fail");
  });

  it("says why and keeps the earlier check when AI does not answer", async () => {
    runAI.mockResolvedValue({ status: "unconfigured", message: "AI is not configured yet." });
    await expect(assessWithAI(person, jobId)).rejects.toThrow("not configured");
    expect((await getJobDetail(person.id, jobId))?.fit?.engine).toBe("rules");
  });
});
