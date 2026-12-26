"use client";
import Form from "next/form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { SORTS, type JobFilters } from "@/lib/jobs/list";

export function FilterForm({ filters }: { filters: JobFilters }) {
  return (
    <Form action="/jobs" role="search" className="grid grid-cols-[1fr_auto] items-end gap-3 sm:grid-cols-[1fr_auto_16rem]">
      {filters.status !== "saved" && <input type="hidden" name="status" value={filters.status} />}
      <Field label="Search title, company or location">
        <Input type="search" name="q" defaultValue={filters.q} maxLength={100} />
      </Field>
      <Button type="submit" variant="secondary">
        Search
      </Button>
      <Field label="Order" className="col-span-2 sm:col-span-1">
        <Select name="sort" defaultValue={filters.sort} onChange={(e) => e.currentTarget.form?.requestSubmit()}>
          {Object.entries(SORTS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
    </Form>
  );
}
