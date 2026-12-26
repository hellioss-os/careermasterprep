"use server";
import { revalidatePath } from "next/cache";
import { userAction } from "@/lib/action";
import { parseJobPage, parseJobText, type JobDraft } from "@/lib/jobs/parse";
import { assessSchema, editJobSchema, jobIdSchema, newJobSchema, readLinkSchema, readTextSchema, startApplicationSchema } from "@/lib/jobs/schema";
import { assessWithAI, assessWithRules, createJob, deleteJob, dismissJob, findJobByUrl, restoreJob, startApplication, updateJob } from "./core";
import { fetchPage, type FetchFailure } from "./fetch-page";

export type LinkResult = { status: "read"; draft: JobDraft; url: string; note: string | null } | { status: "saved_before"; id: string } | { status: "refused"; url: string; message: string };

const REFUSALS: Record<FetchFailure, string> = {
  bad_url: "This link cannot be read. It must be an ordinary http or https page.",
  no_fetch_site: "LinkedIn, Indeed and Glassdoor do not allow apps to read their pages, so this link was not opened.",
  private_address: "This link does not lead to a public website, so it was not opened.",
  not_found: "The site says this page does not exist. The job may have been taken down.",
  refused: "The site refused to show this page to the app. It may need a sign-in or block automated visits.",
  server_error: "The site answered with an error.",
  timeout: "The site took longer than 8 seconds to answer.",
  not_html: "This link leads to a file or another format, not a web page.",
  too_many_redirects: "This link forwards too many times.",
  unreachable: "The site could not be reached. Check the link.",
};

export const readJobLink = userAction(readLinkSchema, async function readJobLink(input, user): Promise<LinkResult> {
  const url = input.url!;
  const known = await findJobByUrl(user.id, url);
  if (known) return { status: "saved_before", id: known };
  const page = await fetchPage(url);
  if (!page.ok) return { status: "refused", url, message: REFUSALS[page.reason] };
  const { draft, problem } = parseJobPage(page.html, page.url, user.profile.timeZone);
  if (problem === "wall") return { status: "refused", url, message: "The page asked for a sign-in or a check that a person is visiting, so its text was not read." };
  if (problem === "empty") return { status: "refused", url, message: "The page was opened but has almost no text of its own. Many sites load the job later, which the app cannot see." };
  return { status: "read", draft, url, note: problem === "several_jobs" ? "This page lists several jobs, so check that the details below are for the one you mean." : null };
});

export const readJobText = userAction(readTextSchema, async function readJobText({ text, url }, user): Promise<LinkResult> {
  const known = url && (await findJobByUrl(user.id, url));
  if (known) return { status: "saved_before", id: known };
  return { status: "read", draft: parseJobText(text), url: url ?? "", note: null };
});

export const saveJob = userAction(newJobSchema, async function saveJob(input, user) {
  const result = await createJob(user, input);
  if (result.status === "created") revalidatePath("/jobs");
  return result;
});

export const editJob = userAction(editJobSchema, async function editJob(input, user) {
  await updateJob(user, input);
  revalidatePath("/jobs", "layout");
});

export const dismiss = userAction(jobIdSchema, async function dismiss({ id }, user) {
  await dismissJob(user.id, id);
  revalidatePath("/jobs", "layout");
});

export const restore = userAction(jobIdSchema, async function restore({ id }, user) {
  await restoreJob(user.id, id);
  revalidatePath("/jobs", "layout");
});

export const removeJob = userAction(jobIdSchema, async function removeJob({ id }, user) {
  await deleteJob(user.id, id);
  revalidatePath("/jobs");
});

export const apply = userAction(startApplicationSchema, async function apply(input, user) {
  const id = await startApplication(user.id, input);
  revalidatePath("/jobs", "layout");
  revalidatePath("/applications", "layout");
  revalidatePath("/dashboard");
  return id;
});

export const checkFit = userAction(assessSchema, async function checkFit({ id, engine }, user) {
  await (engine === "ai" ? assessWithAI : assessWithRules)(user, id);
  revalidatePath("/jobs", "layout");
});
