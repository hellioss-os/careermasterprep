import type { Metadata } from "next";
import Link from "next/link";
import { PreferencesForm } from "@/components/preferences-form";
import { Button } from "@/components/ui/button";
import { Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { countryOptions } from "@/lib/profile/countries";
import { hasSampleData } from "@/server/account/sample";
import { DeleteAccount, SampleData } from "./account-controls";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = await requireUser();
  const sample = await hasSampleData(user.id);
  return (
    <>
      <PageHeader
        title="Settings"
        lead={`Signed in as ${user.email}`}
        actions={
          <Button asChild variant="secondary">
            <Link href="/settings/integrations">Connections</Link>
          </Button>
        }
      />
      <Exhibit title="Preferences">
        <div className="pt-3">
          <PreferencesForm profile={user.profile} countries={countryOptions()} submitLabel="Save preferences" />
        </div>
      </Exhibit>
      <Exhibit title="Sample data">
        <SampleData loaded={sample} />
      </Exhibit>
      <Exhibit title="Your data">
        <div className="flex flex-col items-start gap-4">
          <p className="max-w-prose text-sm text-text-muted">Download everything you have entered as one JSON file. Uploaded files are downloaded from the CV page.</p>
          <Button asChild variant="secondary">
            <a href="/api/account/export" download>
              Download my data
            </a>
          </Button>
          <DeleteAccount email={user.email} />
        </div>
      </Exhibit>
    </>
  );
}
