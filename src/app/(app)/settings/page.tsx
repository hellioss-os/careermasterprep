import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  return <PageHeader title="Settings" lead={`Signed in as ${user.email}`} />;
}
