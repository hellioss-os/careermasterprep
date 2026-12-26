import "server-only";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { cvVersions, db } from "@/db";
import { runAI } from "@/lib/ai";
import { blankContent } from "@/lib/cv/content";
import { startingHeader } from "@/lib/cv/header";
import { fitCv, printedLines, unprintable } from "@/lib/cv/page";
import { emphasise, tailor } from "@/lib/cv/tailor";
import { allBullets, replaceBullet, reviewEdits } from "@/lib/cv/suggestions";
import { scorerFor } from "@/lib/cv/relevance";
import { plainText } from "@/lib/cv/text";
import { blocks, checkTruth, type TruthJob } from "@/lib/cv/truth";
import { todayIn } from "@/lib/dates";
import type { CvContent, TruthIssue } from "@/lib/domain/cv";
import type { CvTemplate } from "@/lib/domain/preparation";
import { UserError } from "@/lib/errors";
import { jobLabel } from "@/lib/cv/labels";
import { plural } from "@/lib/utils";
import { listConfirmedFacts } from "@/server/facts/queries";
import { insertVersion, uploadedText, type CvUser } from "./core";
import { toFactInput, truthJob } from "./queries";

export type TailoredCv = {
  cvVersionId: string;
  /** What the truth check found. Anything at level "block" stops export. */
  issues: TruthIssue[];
  /** Pages of the rendered PDF, or null when it could not be rendered. */
  pageCount: number | null;
  /** "rules" chose and ordered lines without changing words. "ai" also reworded some of them. */
  engine: "rules" | "ai";
  /** Sentences of the person's own summary that no confirmed fact supports. They are not on the CV, and the person is told. */
  summaryLeftOut: string[];
};

type FactRow = Awaited<ReturnType<typeof listConfirmedFacts>>[number];

/** The person's own latest CV, for contact details, places, links and a summary. */
async function latestContent(userId: string): Promise<CvContent | null> {
  const [row] = await db()
    .select({ content: cvVersions.content })
    .from(cvVersions)
    .where(and(eq(cvVersions.userId, userId), eq(cvVersions.isSample, false), isNotNull(cvVersions.content)))
    .orderBy(desc(cvVersions.updatedAt))
    .limit(1);
  return row?.content ?? null;
}

/** Better wording from AI for lines already chosen. Null when AI is not set up, fails, or offers nothing that passes. */
async function reword(user: CvUser, content: CvContent, facts: FactRow[], job: TruthJob, template: CvTemplate, today: string): Promise<CvContent | null> {
  const lines = allBullets(content).filter((b) => b.factIds.length > 0);
  if (!lines.length) return null;
  const cited = new Set(lines.flatMap((b) => b.factIds));
  const result = await runAI(user.id, "suggest_cv_edits", (ai) =>
    ai.suggestCvEdits({ bullets: lines.map((b) => ({ ...b, text: plainText(b.text) })), facts: facts.filter((f) => cited.has(f.id)).map(toFactInput), jobDescription: job.description.slice(0, 20_000) }),
  );
  if (result.status !== "ok") return null;
  const { suggestions } = reviewEdits(result.data.edits, { content, facts, job, today });
  const scorer = scorerFor(job);
  let next = content;
  // Nobody has looked at these yet, so one that would need a second look is left out as well.
  for (const s of suggestions.filter((s) => s.warnings.length === 0)) {
    const tried = replaceBullet(next, s.bulletId, { text: emphasise(s.after, scorer), factIds: s.factIds });
    if (!fitCv(tried, template).over) next = tried;
  }
  if (next === content || blocks(checkTruth({ content: next, facts, job, today })).length > blocks(checkTruth({ content, facts, job, today })).length) return null;
  return next;
}

/** Makes one CV version for one job from confirmed facts only. */
export async function createTailoredCv(user: CvUser, input: { jobId: string; name: string; template: CvTemplate }): Promise<TailoredCv> {
  const [facts, job, latest, uploaded] = await Promise.all([listConfirmedFacts(user.id), truthJob(user.id, input.jobId), latestContent(user.id), uploadedText(user.id)]);
  if (!job) throw new UserError("That job no longer exists.");
  if (facts.length === 0) throw new UserError("You have no confirmed career facts yet. Confirm some on the Career facts page first.");
  const today = todayIn(user.timeZone);
  const header = startingHeader({ email: user.email, previous: latest, uploaded, facts, job, today });
  const previous = { ...(latest ?? blankContent(user.fullName, "")), contactLine: header.contactLine, summary: header.summary };
  const { content: chosen, leftOut } = tailor({ person: { fullName: user.fullName, contactLine: user.email }, facts, job, template: input.template, today, previous });

  const reworded = await reword(user, chosen, facts, job, input.template, today);
  const content = reworded ?? chosen;
  const reason = `Tailored for ${jobLabel(job)}${leftOut.length ? `, with ${plural(leftOut.length, "line or entry", "lines or entries")} left out` : ""}${header.leftOut.length ? `. ${plural(header.leftOut.length, "sentence")} of your summary left out, because your confirmed facts do not support ${header.leftOut.length === 1 ? "it" : "them"}` : ""}${reworded ? ". AI reworded some lines" : ""}`;
  const cvVersionId = await insertVersion({ userId: user.id, name: input.name, jobId: input.jobId, content, template: input.template }, reason.slice(0, 500));
  const printable = unprintable(printedLines(content, input.template).join("")).length === 0;
  return { cvVersionId, issues: checkTruth({ content, facts, job, today }), pageCount: printable ? fitCv(content, input.template).pages.length : null, engine: reworded ? "ai" : "rules", summaryLeftOut: header.leftOut };
}
