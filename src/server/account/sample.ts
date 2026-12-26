import "server-only";
import { and, eq } from "drizzle-orm";
import { applicationEvents, applications, db, jobs, messages } from "@/db";
import { todayIn } from "@/lib/dates";
import type { Stage } from "@/lib/domain/stages";

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Made-up employers. Every record is flagged isSample and shown with a badge. */
export async function loadSampleData(user: { id: string; timeZone: string }) {
  const today = todayIn(user.timeZone);
  const existing = await db()
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.userId, user.id), eq(applications.isSample, true)))
    .limit(1);
  if (existing.length) return;

  const job = (key: string, values: Partial<typeof jobs.$inferInsert>) => ({
    id: crypto.randomUUID(),
    userId: user.id,
    source: "manual" as const,
    dedupeKey: `sample:${key}`,
    isSample: true,
    ...values,
  });
  const northgate = job("northgate", {
    title: "Business Analyst Intern",
    company: "Northgate Advisory",
    location: "Jakarta, Indonesia",
    status: "applied",
    deadline: addDays(today, 2),
    description:
      "This is a made-up posting.\n\nYou will support a project team with research, Excel analysis and client presentations.\n\nRequirements:\nFinal-year student in any discipline.\nStrong Excel and PowerPoint skills.\nFluent English and Bahasa Indonesia.\nExperience leading a student organisation is a plus.",
  });
  const meridian = job("meridian", {
    title: "Associate Consultant, Graduate Programme",
    company: "Meridian Strategy",
    location: "Singapore",
    status: "applied",
    description:
      "This is a made-up posting.\n\nJoin our graduate programme and rotate across strategy and operations projects.\n\nRequirements:\nBachelor's degree, graduating by August 2027.\nApplicants must have the right to work in Singapore. We are unable to sponsor work passes.\nStrong analytical and communication skills.",
  });
  const saved = job("kelana", {
    title: "Strategy Analyst",
    company: "Kelana Foods",
    location: "Tangerang, Indonesia",
    deadline: addDays(today, 9),
    description:
      "This is a made-up posting.\n\nWork with the commercial strategy team on pricing and market analysis.\n\nRequirements:\nAt least 1 year of relevant experience, internships included.\nSQL or Excel modelling.\nFluent Bahasa Indonesia.",
  });

  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
  const app = (values: { jobId: string; company: string; roleTitle: string; stage: Stage } & Partial<typeof applications.$inferInsert>) => ({
    id: crypto.randomUUID(),
    userId: user.id,
    isSample: true,
    ...values,
  });
  const first = app({
    jobId: northgate.id,
    company: northgate.company!,
    roleTitle: northgate.title!,
    location: northgate.location!,
    stage: "preparing",
    deadline: addDays(today, 2),
    stageChangedAt: daysAgo(3),
    nextAction: "Finish the cover letter",
    nextActionDue: addDays(today, 1),
  });
  const second = app({
    jobId: meridian.id,
    company: meridian.company!,
    roleTitle: meridian.title!,
    location: meridian.location!,
    stage: "submitted",
    submittedOn: addDays(today, -8),
    stageChangedAt: daysAgo(8),
    nextAction: "Practise a profitability case",
    nextActionDue: addDays(today, 5),
  });
  const event = (applicationId: string, values: Partial<typeof applicationEvents.$inferInsert>, age: number) => ({
    userId: user.id,
    applicationId,
    type: "created" as const,
    occurredAt: daysAgo(age),
    ...values,
  });

  await db().batch([
    db().insert(jobs).values([northgate, meridian, saved]),
    db().insert(applications).values([first, second]),
    db()
      .insert(applicationEvents)
      .values([
        event(first.id, { toStage: "preparing" }, 3),
        event(second.id, { toStage: "preparing" }, 12),
        event(second.id, { type: "stage_changed", fromStage: "preparing", toStage: "submitted" }, 8),
      ]),
    db()
      .insert(messages)
      .values({
        userId: user.id,
        applicationId: second.id,
        channel: "email",
        sender: "Meridian Recruiting",
        subject: "Next step in your application",
        body: "This is a made-up message.\n\nThank you for your application. Please complete your assessment by the end of next week. It includes numerical reasoning.",
        receivedOn: today,
        suggestedStage: "assessment",
        suggestionQuote: "complete your assessment",
        suggestionConfidence: "high",
        suggestionStatus: "pending",
      }),
  ]);
}

export async function removeSampleData(userId: string) {
  const sample = db()
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.userId, userId), eq(applications.isSample, true)));
  const ids = (await sample).map((row) => row.id);
  // Messages outlive their application by design, so sample ones are removed by name first.
  await Promise.all(ids.map((id) => db().delete(messages).where(and(eq(messages.userId, userId), eq(messages.applicationId, id)))));
  await db().batch([
    db().delete(applications).where(and(eq(applications.userId, userId), eq(applications.isSample, true))),
    db().delete(jobs).where(and(eq(jobs.userId, userId), eq(jobs.isSample, true))),
  ]);
}

export async function hasSampleData(userId: string) {
  const rows = await db()
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.userId, userId), eq(jobs.isSample, true)))
    .limit(1);
  return rows.length > 0;
}
