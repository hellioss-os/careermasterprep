import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { jobName } from "@/lib/jobs/list";
import { getOwnedJob } from "@/server/jobs/queries";
import { EditJob } from "./edit-job";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({ params }: PageProps<"/jobs/[id]/edit">) {
  const user = await requireUser();
  const job = await getOwnedJob(user.id, (await params).id);
  if (!job) notFound();
  const { id, title, company, location, employmentType, salary, postedOn, deadline, description, source } = job;
  return (
    <>
      <PageHeader title={`Edit ${jobName(job)}`} lead="Saving runs the eligibility and fit checks again." />
      <EditJob id={id} url={job.url ?? ""} textLocked={source !== "manual" && Boolean(description)} values={{ title, company, location, employmentType, salary, postedOn, deadline, description }} />
    </>
  );
}
