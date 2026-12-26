"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import type { Profile } from "@/db/schema";
import { LANGUAGE_LEVELS, WORK_AUTHORIZATION_LABELS, type Language, type WorkAuthorization } from "@/lib/domain/profile";
import { savePreferences } from "@/server/profile/actions";

const ZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Singapore", "Asia/Kuala_Lumpur", "Asia/Hong_Kong", "Asia/Tokyo", "Australia/Sydney", "Europe/London", "America/New_York", "UTC"];

/** Used once when someone joins, and again in settings. */
export function PreferencesForm({ profile, doneHref, submitLabel }: { profile: Profile; doneHref?: string; submitLabel: string }) {
  const router = useRouter();
  const [languages, setLanguages] = useState<Language[]>(profile.languages);
  const [permits, setPermits] = useState<WorkAuthorization[]>(profile.workAuthorizations);
  const [saved, setSaved] = useState(false);
  const { run, pending, error, fieldErrors } = useAction(savePreferences, () => {
    setSaved(true);
    if (doneHref) router.push(doneHref);
    router.refresh();
  });
  const zones = ZONES.includes(profile.timeZone) ? ZONES : [profile.timeZone, ...ZONES];

  return (
    <form
      method="post"
      className="flex flex-col gap-8"
      onChange={() => setSaved(false)}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const text = (name: string) => String(form.get(name) ?? "");
        run({
          fullName: text("fullName"),
          headline: text("headline"),
          targetRoles: text("targetRoles"),
          targetLocations: text("targetLocations"),
          targetIndustries: text("targetIndustries"),
          graduationMonth: text("graduationMonth"),
          salaryPreference: text("salaryPreference"),
          timeZone: text("timeZone"),
          languages: languages.filter((l) => l.name.trim()),
          workAuthorizations: permits.filter((p) => p.country.trim()),
        });
      }}
    >
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-lg font-semibold">About you</legend>
        <Field label="Full name" error={fieldErrors.fullName}>
          <Input name="fullName" autoComplete="name" defaultValue={profile.fullName} maxLength={120} />
        </Field>
        <Field label="Headline" hint="For example: final-year management student." error={fieldErrors.headline}>
          <Input name="headline" defaultValue={profile.headline} maxLength={160} />
        </Field>
        <Field label="Graduation month" hint="Leave empty if you have not decided or do not want to say." error={fieldErrors.graduationMonth}>
          <Input name="graduationMonth" type="month" defaultValue={profile.graduationMonth ?? ""} />
        </Field>
        <Field label="Time zone" hint="Used for deadlines." error={fieldErrors.timeZone}>
          <Select name="timeZone" defaultValue={profile.timeZone}>
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
        </Field>
      </fieldset>

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-1 text-lg font-semibold">What you are looking for</legend>
        <p className="mb-3 text-sm text-text-muted sm:col-span-2">Separate several with commas. Job fit checks use these.</p>
        <Field label="Roles" error={fieldErrors.targetRoles}>
          <Input name="targetRoles" placeholder="Consulting analyst, Strategy intern" defaultValue={profile.targetRoles.join(", ")} />
        </Field>
        <Field label="Places" error={fieldErrors.targetLocations}>
          <Input name="targetLocations" placeholder="Jakarta, Singapore" defaultValue={profile.targetLocations.join(", ")} />
        </Field>
        <Field label="Industries" error={fieldErrors.targetIndustries}>
          <Input name="targetIndustries" placeholder="Consulting, FMCG" defaultValue={profile.targetIndustries.join(", ")} />
        </Field>
        <Field label="Salary you would accept" hint="Only you see this." error={fieldErrors.salaryPreference}>
          <Input name="salaryPreference" defaultValue={profile.salaryPreference} maxLength={120} />
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-lg font-semibold">Languages</legend>
        {languages.map((language, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:max-w-xl">
            <Field label="Language">
              <Input value={language.name} maxLength={60} onChange={(e) => setLanguages(languages.map((l, j) => (j === i ? { ...l, name: e.target.value } : l)))} />
            </Field>
            <Field label="Level">
              <Select value={language.level} onChange={(e) => setLanguages(languages.map((l, j) => (j === i ? { ...l, level: e.target.value as Language["level"] } : l)))}>
                {LANGUAGE_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level[0]!.toUpperCase() + level.slice(1)}
                  </option>
                ))}
              </Select>
            </Field>
            <Button variant="ghost" size="icon" aria-label={`Remove ${language.name || "language"}`} onClick={() => setLanguages(languages.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        {languages.length < 10 && (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => setLanguages([...languages, { name: "", level: "professional" }])}>
            <Plus aria-hidden />
            Add a language
          </Button>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-lg font-semibold">Right to work</legend>
        <p className="mb-2 max-w-prose text-sm text-text-muted">
          Tell us your status for each country you apply in. Without it, eligibility checks say &ldquo;unverified&rdquo;. We never guess it.
        </p>
        {permits.map((permit, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:max-w-xl">
            <Field label="Country">
              <Input value={permit.country} maxLength={60} onChange={(e) => setPermits(permits.map((p, j) => (j === i ? { ...p, country: e.target.value } : p)))} />
            </Field>
            <Field label="Your status">
              <Select value={permit.status} onChange={(e) => setPermits(permits.map((p, j) => (j === i ? { ...p, status: e.target.value as WorkAuthorization["status"] } : p)))}>
                {Object.entries(WORK_AUTHORIZATION_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </Field>
            <Button variant="ghost" size="icon" aria-label={`Remove ${permit.country || "country"}`} onClick={() => setPermits(permits.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        {permits.length < 10 && (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => setPermits([...permits, { country: "", status: "citizen_or_pr" }])}>
            <Plus aria-hidden />
            Add a country
          </Button>
        )}
      </fieldset>

      {error && <Notice tone="danger">{error}</Notice>}
      {saved && !doneHref && <Notice tone="success">Preferences saved.</Notice>}
      <Button type="submit" pending={pending} className="self-start">
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
