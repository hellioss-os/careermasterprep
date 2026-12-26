import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { AddJob } from "./add-job";

export const metadata: Metadata = { title: "Add a job" };

export default async function NewJobPage({ searchParams }: PageProps<"/jobs/new">) {
  await requireUser();
  const { way } = await searchParams;
  return (
    <>
      <PageHeader title="Add a job and check what it says before you save it" lead="Anything the posting does not state stays empty. Nothing is guessed." />
      <AddJob start={way === "text" ? "text" : "url"} />
    </>
  );
}
