import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { todayIn } from "@/lib/dates";
import { shortName } from "@/lib/tracker/words";
import { getApplication } from "@/server/applications/queries";
import { ApplicationForm } from "../../application-form";

export const metadata: Metadata = { title: "Edit application" };

export default async function EditApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const found = z.uuid().safeParse(id).success ? await getApplication(user.id, id) : null;
  if (!found) notFound();
  const { company, roleTitle, location, deadline, nextAction, nextActionDue, submittedOn, notes, stage, updatedAt } = found.application;
  return (
    <div className="flex flex-col gap-6 wrap-anywhere">
      <PageHeader title={`Edit your ${shortName(company)} application`} lead="To change the stage, go back to the application. Stage changes are kept in its history." />
      <ApplicationForm today={todayIn(user.profile.timeZone)} application={{ id, company, roleTitle, location, deadline, nextAction, nextActionDue, submittedOn, notes, stage, updatedAt }} />
    </div>
  );
}
