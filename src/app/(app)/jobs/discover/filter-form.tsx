"use client";
import Form from "next/form";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import type { RecommendationPage } from "@/lib/domain/discovery";
import { MARKETS, type Market } from "@/lib/domain/mobility";
import { GROUP_KEYS, GROUPS, RECENCY, type DiscoverFilters as Chosen } from "./view";

const markets = Object.entries(MARKETS) as [Market, string][];

/** A choice applies at once. The form stays mounted, so the control keeps the keyboard focus. */
export function DiscoverFilters({ filters, counts, targets }: { filters: Chosen; counts: RecommendationPage["counts"]; targets: string[] }) {
  const inAddress = { country: filters.countries[0] ?? (filters.everywhere && targets.length ? "all" : ""), group: filters.group as string, days: String(filters.days ?? ""), q: filters.q };
  const [shown, setShown] = useState(inAddress);
  const [values, setValues] = useState(inAddress);
  if (JSON.stringify(shown) !== JSON.stringify(inAddress)) {
    setShown(inAddress);
    setValues(inAddress);
  }
  const select = (name: "country" | "group" | "days") => ({
    name,
    value: values[name],
    onChange: (e: React.ChangeEvent<HTMLSelectElement>) => {
      const { form, value } = e.currentTarget;
      setValues({ ...values, [name]: value });
      // After the state has reached the controls, which is what the form sends.
      setTimeout(() => form?.requestSubmit());
    },
  });
  const options = (list: [string, string][]) =>
    list.map(([code, name]) => (
      <option key={code} value={code}>
        {name}
      </option>
    ));
  const mine = markets.filter(([code]) => targets.includes(code));
  return (
    <Form action="/jobs/discover" role="search" aria-label="Filter roles" className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[minmax(0,1.4fr)_auto_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="col-span-2 grid grid-cols-[1fr_auto] items-end gap-3 lg:contents">
        <Field label="Search title, company or place">
          <Input type="search" name="q" value={values.q} maxLength={100} onChange={(e) => setValues({ ...values, q: e.target.value })} />
        </Field>
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </div>
      <Field label="Country" className="col-span-2 sm:col-span-1">
        <Select {...select("country")}>
          <option value="">{targets.length ? "All your target countries" : "All countries"}</option>
          {targets.length > 0 && <option value="all">All countries</option>}
          {mine.length > 0 ? (
            <>
              <optgroup label="One target country">{options(mine)}</optgroup>
              <optgroup label="Other countries">{options(markets.filter((m) => !mine.includes(m)))}</optgroup>
            </>
          ) : (
            options(markets)
          )}
        </Select>
      </Field>
      <Field label="Group">
        <Select {...select("group")}>
          <option value="all">All groups</option>
          {options(GROUP_KEYS.map((key) => [key, `${GROUPS[key].label} (${counts[key]})`]))}
        </Select>
      </Field>
      <Field label="Posted">
        <Select {...select("days")}>
          <option value="">Any time</option>
          {options(RECENCY.map((n) => [String(n), `Last ${n} days`]))}
        </Select>
      </Field>
    </Form>
  );
}
