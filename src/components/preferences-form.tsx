"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAction } from "@/components/use-action";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import type { Profile } from "@/db/schema";
import { MARKETS, type Market } from "@/lib/domain/mobility";
import { LANGUAGE_LEVELS, WORK_AUTHORIZATION_LABELS, type Language, type WorkAuthorization } from "@/lib/domain/profile";
import { MAX_ROWS, suggestForIndonesia } from "@/lib/profile/suggestions";
import { savePreferences } from "@/server/profile/actions";

const ZONES = ["Asia/Jakarta", "Asia/Makassar", "Asia/Jayapura", "Asia/Singapore", "Asia/Kuala_Lumpur", "Asia/Hong_Kong", "Asia/Tokyo", "Australia/Sydney", "Europe/London", "America/New_York", "UTC"];

const markets = Object.entries(MARKETS) as [Market, string][];

/** Used once when someone joins, and again in settings. `countries` comes from the server, see countryOptions(). */
export function PreferencesForm({ profile, countries, doneHref, submitLabel }: { profile: Profile; countries: { code: string; name: string }[]; doneHref?: string; submitLabel: string }) {
  const router = useRouter();
  const [roles, setRoles] = useState(profile.targetRoles.join(", "));
  const [nationality, setNationality] = useState(profile.nationality ?? "");
  const [years, setYears] = useState(profile.experienceYears?.toString() ?? "");
  const [targets, setTargets] = useState<Market[]>(profile.targetCountries.filter((code): code is Market => Object.hasOwn(MARKETS, code)));
  const [filledIn, setFilledIn] = useState(false);
  const [languages, setLanguages] = useState<Language[]>(profile.languages);
  const [permits, setPermits] = useState<WorkAuthorization[]>(profile.workAuthorizations);
  const [saved, setSaved] = useState(false);
  const { run, pending, error, fieldErrors } = useAction(savePreferences, () => {
    setSaved(true);
    if (doneHref) router.push(doneHref);
    router.refresh();
  });
  const fillIn = () => {
    const next = suggestForIndonesia({ nationality, targetRoles: roles, targetCountries: targets, experienceYears: years, languages, workAuthorizations: permits });
    setNationality(next.nationality);
    setRoles(next.targetRoles);
    setTargets(next.targetCountries);
    setYears(next.experienceYears);
    setLanguages(next.languages);
    setPermits(next.workAuthorizations);
    setFilledIn(true);
    setSaved(false);
  };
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
          nationality,
          targetCountries: targets,
          experienceYears: years,
          languages: languages.filter((l) => l.name.trim()),
          workAuthorizations: permits.filter((p) => p.country.trim()),
        });
      }}
    >
      {profile.nationality === null && (
        <div className="flex flex-col items-start gap-3 border-b border-border pb-6">
          <p className="max-w-prose text-sm text-text-muted">
            Indonesian, and looking for a first job at home or abroad? This puts suggested answers into the empty fields below: nationality, countries, right to work, roles, years of experience and language.
          </p>
          <Button variant="secondary" className="h-auto py-2 text-left whitespace-normal shrink" onClick={fillIn}>
            Fill in for an Indonesian student or graduate
          </Button>
          {filledIn && (
            <Notice title="Suggestions are filled in, not saved">Check each one and change what is not true for you. They are kept only when you save.</Notice>
          )}
        </div>
      )}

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

      <fieldset id="goals" className="grid scroll-mt-6 gap-5 sm:grid-cols-2">
        <legend className="mb-1 text-lg font-semibold">What you are looking for</legend>
        <p className="mb-3 text-sm text-text-muted sm:col-span-2">Separate several with commas. The list of vacancies and job checks use these.</p>
        <Field label="Roles" className="sm:col-span-2" error={fieldErrors.targetRoles}>
          <Input name="targetRoles" placeholder="Consulting analyst, Strategy intern" value={roles} onChange={(e) => setRoles(e.target.value)} />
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

      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-lg font-semibold">Countries and experience</legend>
        <Field label="Nationality" hint="Some vacancies are open to citizens of one country only. It is never used to guess your right to work." error={fieldErrors.nationality}>
          <Select name="nationality" value={nationality} onChange={(e) => setNationality(e.target.value)}>
            <option value="">Not given</option>
            {countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Full years of work after your studies" hint="Internships do not count. Enter 0 if you have not worked full time yet." error={fieldErrors.experienceYears}>
          <Input name="experienceYears" inputMode="numeric" autoComplete="off" maxLength={2} value={years} onChange={(e) => setYears(e.target.value)} />
        </Field>
        <div role="group" aria-labelledby="target-countries" aria-describedby="target-countries-hint" className="flex flex-col gap-1.5 sm:col-span-2">
          <p id="target-countries" className="text-sm font-semibold">
            Target countries
          </p>
          <p id="target-countries-hint" className="text-xs text-text-muted">
            Where you would take a job. Vacancies there come first in your list.
          </p>
          <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3 lg:grid-cols-4">
            {markets.map(([code, name]) => (
              <label key={code} className="flex min-h-11 items-center gap-2.5 text-sm lg:min-h-8">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-accent lg:size-4"
                  checked={targets.includes(code)}
                  onChange={(e) => setTargets(e.target.checked ? [...targets, code] : targets.filter((t) => t !== code))}
                />
                {name}
              </label>
            ))}
          </div>
          {fieldErrors.targetCountries && <p className="text-sm text-danger">{fieldErrors.targetCountries[0]}</p>}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-lg font-semibold">Right to work</legend>
        <p className="mb-2 max-w-prose text-sm text-text-muted">
          Tell us your status for each country you apply in. Without it, vacancies stay &ldquo;not verified&rdquo;. We never guess it.
        </p>
        <datalist id="market-names">
          {markets.map(([code, name]) => (
            <option key={code} value={name} />
          ))}
        </datalist>
        {permits.map((permit, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2 sm:max-w-xl">
            <Field label="Country">
              <Input value={permit.country} maxLength={60} list="market-names" onChange={(e) => setPermits(permits.map((p, j) => (j === i ? { ...p, country: e.target.value } : p)))} />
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
        {permits.length < MAX_ROWS && (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => setPermits([...permits, { country: "", status: "citizen_or_pr" }])}>
            <Plus aria-hidden />
            Add a country
          </Button>
        )}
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
        {languages.length < MAX_ROWS && (
          <Button variant="secondary" size="sm" className="self-start" onClick={() => setLanguages([...languages, { name: "", level: "professional" }])}>
            <Plus aria-hidden />
            Add a language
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
