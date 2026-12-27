"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { userAction } from "@/lib/action";
import type { CurrentUser } from "@/lib/auth/user";
import { CV_TEMPLATES, MAX_BATCH, type CvTemplate } from "@/lib/domain/preparation";
import { UserError } from "@/lib/errors";
import { jobName } from "@/lib/jobs/list";
import { MAX_DESCRIPTION } from "@/lib/jobs/parse";
import { tidyParagraphs } from "@/lib/jobs/text";
import { countConfirmedFacts, getOwnedJob } from "@/server/jobs/queries";
import { LEAST_FULL_TEXT } from "@/lib/jobs/excerpt";
import { saveFullText } from "../posting";
import { createTailoredCv, dismissPosting, prepareSelection, requestRefresh, savePosting, undoDismissPosting } from "./source";

const posting = z.object({ id: z.uuid() });
const vacancy = z.object({ kind: z.enum(["posting", "job"]), id: z.uuid() });
const fullText = z
  .string()
  .max(400_000, "This text is too long.")
  .transform(tidyParagraphs)
  .pipe(z.string().min(LEAST_FULL_TEXT, "This is still only an excerpt. Paste the whole text, with what the role asks for.").max(MAX_DESCRIPTION, `Keep the text under ${MAX_DESCRIPTION.toLocaleString("en-GB")} characters.`));

/** The person's own job for a vacancy, saved now if it was not yet. */
const jobFor = (user: CurrentUser, { kind, id }: z.output<typeof vacancy>) => (kind === "job" ? Promise.resolve(id) : savePosting(user.id, id));

/*
 * Saving and dismissing do not call revalidatePath. That would load the list again and take away the row with its
 * Undo while the person is still on it. Every other screen reads these records afresh when it opens.
 */
export const saveRole = userAction(posting, async function saveRole({ id }, user) {
  return savePosting(user.id, id);
});

export const dismissRole = userAction(posting, async function dismissRole({ id }, user) {
  await dismissPosting(user.id, id);
  return null;
});

export const undoDismissRole = userAction(posting, async function undoDismissRole({ id }, user) {
  await undoDismissPosting(user.id, id);
  return null;
});

export const checkForNewRoles = userAction(z.null(), async function checkForNewRoles(_, user) {
  await requestRefresh(user);
  revalidatePath("/jobs/discover");
  return null;
});

/** Saves the vacancy with the text the person pasted, and returns the job. */
export const addFullText = userAction(vacancy.extend({ text: fullText }), async function addFullText({ text, ...from }, user) {
  const id = await jobFor(user, from);
  await saveFullText(user, id, text);
  revalidatePath(`/jobs/${id}`);
  return id;
});

/** Saves the vacancy, with its full text when the person pasted it, and makes one CV for it from confirmed facts. */
export const tailorRole = userAction(vacancy.extend({ template: z.enum(CV_TEMPLATES), text: fullText.optional() }), async function tailorRole({ template, text, ...from }, user) {
  // Before saving, so that a refusal leaves nothing behind.
  if (!(await countConfirmedFacts(user.id))) throw new UserError("You have no confirmed career facts yet. Confirm some on the Career facts page first.");
  const jobId = await jobFor(user, from);
  if (text) await saveFullText(user, jobId, text);
  const job = await getOwnedJob(user.id, jobId);
  if (!job) throw new UserError("That job no longer exists.");
  const { cvVersionId } = await createTailoredCv({ id: user.id, email: user.email, timeZone: user.profile.timeZone, fullName: user.profile.fullName }, { jobId, name: jobName(job).slice(0, 100), template });
  revalidatePath("/cv");
  return { jobId, cvVersionId };
});

const saveTexts = userAction(z.array(vacancy.extend({ text: fullText })).max(MAX_BATCH), async function saveTexts(texts, user) {
  // One after another: the same role on two boards is one job, and the second has to find the first.
  const saved: { from: string; jobId: string }[] = [];
  for (const { text, ...from } of texts) {
    const jobId = await jobFor(user, from);
    await saveFullText(user, jobId, text);
    saved.push({ from: from.id, jobId });
  }
  return saved;
});

type Chosen = { postingIds: string[]; jobIds: string[]; template: CvTemplate; withCoverLetter: boolean; texts: { kind: "posting" | "job"; id: string; text: string }[] };

/** Stores the texts first, then hands the choice to prepareSelection, which checks the user, the input and who owns each job. */
export async function prepareSelected({ texts, ...chosen }: Chosen): Promise<Awaited<ReturnType<typeof prepareSelection>>> {
  if (!texts.length) return prepareSelection(chosen);
  const saved = await saveTexts(texts);
  if (!saved.ok) return { ok: false, error: saved.fieldErrors ? "One of the texts is still only an excerpt, or is too long. Paste the whole vacancy, or leave the field empty." : saved.error };
  return prepareSelection({ ...chosen, postingIds: chosen.postingIds.filter((id) => !saved.data.some((s) => s.from === id)), jobIds: [...chosen.jobIds, ...saved.data.map((s) => s.jobId)] });
}
