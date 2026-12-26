import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { todayIn } from "@/lib/dates";
import { ApplicationForm } from "../application-form";

export const metadata: Metadata = { title: "Add application" };

export default async function NewApplicationPage() {
  const user = await requireUser();
  return (
    <>
      <PageHeader
        title="Add an application you want to track"
        lead={
          <>
            Only the company and role are required. If you have the job post, <Link href="/jobs/new" className="font-semibold text-accent-strong underline">add the job first</Link> and start from there.
          </>
        }
      />
      <ApplicationForm today={todayIn(user.profile.timeZone)} />
    </>
  );
}
