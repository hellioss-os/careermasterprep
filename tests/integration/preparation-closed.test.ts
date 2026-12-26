import { eq } from "drizzle-orm";
import { afterAll, expect, it } from "vitest";
import { db, jobs, postings } from "@/db";
import { describeDb } from "./helpers";
import { choose, freshPeople, owner, start } from "./preparation-kit";
import * as core from "@/server/preparation/core";

describeDb("choosing a vacancy that has just closed", () => {
  freshPeople();
  const board = `test-${crypto.randomUUID()}`;
  afterAll(() => db().delete(postings).where(eq(postings.board, board)));

  it("names it and saves nothing", async () => {
    const base = { adapter: "greenhouse" as const, board, company: "Test Co", countries: ["ID"], url: "https://example.com/1", description: "Work", sponsorship: { status: "unknown" as const, evidence: [] } };
    const [open, closed] = await db()
      .insert(postings)
      .values([
        { ...base, externalId: "1", title: "Open Analyst", dedupeKey: `${board} 1` },
        { ...base, externalId: "2", title: "Closed Analyst", dedupeKey: `${board} 2`, closedAt: new Date() },
      ])
      .returning();
    await expect(start([], { postingIds: [open!.id, closed!.id] })).rejects.toThrow("Closed Analyst at Test Co");
    expect(await db().select().from(jobs).where(eq(jobs.userId, owner.id))).toEqual([]);
    expect(await core.createBatch(owner, choose([], { postingIds: [open!.id] }))).toMatch(/^[0-9a-f-]{36}$/);
  });
});
