import type { Metadata } from "next";
import { PreferencesForm } from "@/components/preferences-form";
import { Exhibit, PageHeader } from "@/components/ui/page";
import { requireUser } from "@/lib/auth/user";
import { countryOptions } from "@/lib/profile/countries";
import { SkipButton } from "./skip-button";

export const metadata: Metadata = { title: "Set up" };

export default async function OnboardingPage() {
  const { profile } = await requireUser();
  return (
    <>
      <PageHeader
        title="Tell us what you are aiming for"
        lead="The list of vacancies and job checks use these answers. Everything is optional, and you can change it in Settings."
        actions={<SkipButton />}
      />
      <Exhibit title="Your preferences">
        <div className="pt-3">
          <PreferencesForm profile={profile} countries={countryOptions()} doneHref="/dashboard" submitLabel="Save and continue" />
        </div>
      </Exhibit>
    </>
  );
}
