import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { careerFacts, cvVersions, db, documents, jobs, postings, profiles } from "@/db";
import { createVersion } from "@/server/cv/core";
import { createTailoredCv } from "@/server/cv/tailor";
import { dismissPosting } from "@/server/discovery/core";
import { listRecommendations } from "@/server/discovery/queries";
import { createTestUser, describeDb } from "./helpers";
import { NO_FILTERS } from "@/lib/domain/discovery";

describeDb("from an uploaded CV and real postings to one CV", () => {
  let owner: Awaited<ReturnType<typeof createTestUser>>;
  const board = `test-${crypto.randomUUID()}`;
  beforeAll(async () => {
    owner = await createTestUser();
  });
  afterAll(async () => {
    await db().delete(postings).where(eq(postings.board, board));
    await owner.cleanup();
  });

  it("starts with the person's own contact details and the supported part of their summary", async () => {
    const extractedText = "Rani Contoh\nBandung | +62 800 0000 0000 | rani@example.com\nInterviewed 14 shop owners at Lintas Advisory and built sales reports in Excel. Raised revenue by 35% in one month.\nEXPERIENCE\nIntern";
    await db().insert(documents).values({ userId: owner.id, fileName: "cv.pdf", mimeType: "application/pdf", sizeBytes: 1, sha256: "h", storageKey: `test/${owner.id}/h`, extractedText });
    await db().insert(careerFacts).values({ userId: owner.id, kind: "experience", title: "Research Intern", organization: "Lintas Advisory", startDate: "Jun 2025", endDate: "Aug 2025", detail: "Interviewed 14 shop owners. Built sales reports in Excel." });
    const [job] = await db().insert(jobs).values({ userId: owner.id, source: "manual", dedupeKey: "h", title: "Analyst", company: "Acme", description: "Excel needed." }).returning();
    const user = { id: owner.id, timeZone: owner.timeZone, fullName: "Rani Contoh", email: "login@example.com" };
    const made = await createTailoredCv(user, { jobId: job!.id, name: "One", template: "one_page" });
    expect(made).toMatchObject({ engine: "rules", pageCount: 1, issues: [] });
    const plain = await createVersion(user, { start: "facts", name: "Two", jobId: null, sourceId: null });
    for (const id of [made.cvVersionId, plain]) {
      const [cv] = await db().select().from(cvVersions).where(eq(cvVersions.id, id));
      expect(cv!.content!.contactLine).toBe("Bandung | +62 800 0000 0000 | rani@example.com");
      expect(cv!.content!.summary.text.replaceAll("**", "")).toBe("Interviewed 14 shop owners at Lintas Advisory and built sales reports in Excel.");
    }
  });

  it("shows a role listed for several cities once, and hides all of it when dismissed", async () => {
    const title = `Quokka Analyst ${board.slice(5, 13)}`;
    const base = { adapter: "greenhouse" as const, board, title, company: "Test Co", countries: ["GB"], url: "https://example.com/1", description: "Work", postedOn: "2026-12-01", sponsorship: { status: "unknown" as const, evidence: [] } };
    const rows = await db().insert(postings).values(["London", "Leeds", "Bath"].map((location) => ({ ...base, externalId: location, location, url: `https://example.com/${location}`, requirements: { skills: [], languages: [], degree: null, graduation: null, minYears: null, workAuthorization: null, sponsorship: null, textKey: "0123456789abcdef" }, dedupeKey: `${board} ${location}` }))).returning();
    const [profile] = await db().select().from(profiles).where(eq(profiles.userId, owner.id));
    const list = () => listRecommendations({ id: owner.id, email: "a@example.com", profile: profile! } as Parameters<typeof listRecommendations>[0], { ...NO_FILTERS, q: title });
    const { items, total } = await list();
    expect(total).toBe(1);
    const [item] = items;
    expect([item!.posting.location, ...item!.otherPlaces.map((o) => o.place)].sort()).toEqual(["Bath", "Leeds", "London"]);
    expect(item!.otherPlaces.every((o) => o.url === `https://example.com/${o.place}`)).toBe(true);
    await dismissPosting(owner.id, rows[2]!.id);
    expect((await list()).total).toBe(0);
  });
});
