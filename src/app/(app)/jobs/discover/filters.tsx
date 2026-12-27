"use client";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Popover } from "radix-ui";
import { useId, useOptimistic, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/field";
import { PLATFORM_LABELS, PLATFORMS, type RecommendationPage } from "@/lib/domain/discovery";
import { MARKETS, SPONSORSHIP_CLASS_LABELS, SPONSORSHIP_CLASSES, type Market } from "@/lib/domain/mobility";
import { cn, plural } from "@/lib/utils";
import { activeFilters, discoverHref, GROUP_KEYS, GROUPS, inSheet, RECENCY, type DiscoverFilters } from "./view";

type Change = (change: Partial<DiscoverFilters>) => void;
type Props = { filters: DiscoverFilters; counts: RecommendationPage["counts"]; total: number; targets: string[]; hasGraduation: boolean };

const MARKET_KEYS = Object.keys(MARKETS) as Market[];
/** Offered first when they are no target countries already. */
const COMMON = ["ID", "SG", "GB", "AU", "MY"];
const toggled = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

/** The search is always in view. Every choice applies at once and lives in the address. */
export function Filters({ filters, counts, total, targets, hasGraduation }: Props) {
  const router = useRouter();
  // What the person chose, before the server has answered, so that quick choices add up.
  const [now, show] = useOptimistic(filters);
  const [pending, start] = useTransition();
  const change: Change = (part) =>
    start(() => {
      show({ ...now, ...part, page: 1 });
      router.push(discoverHref(now, part), { scroll: false });
    });
  const inUse = inSheet(now);
  const groups = { filters: now, change, counts, targets, hasGraduation };
  return (
    <div className="flex flex-col gap-3">
      <SearchFields filters={now} change={change} />
      <div className="flex flex-wrap items-center gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary" className="lg:hidden">
              <SlidersHorizontal aria-hidden />
              {inUse ? `Filters, ${inUse} in use` : "Filters"}
            </Button>
          </DialogTrigger>
          <DialogContent title="Filters" description="Each choice applies at once.">
            {MENUS.map(({ label, Body }) => (
              <section key={label} className="flex flex-col gap-1 border-t border-border pt-3">
                <h3 className="text-sm font-semibold">{label}</h3>
                <Body {...groups} />
              </section>
            ))}
            <div className="sticky -bottom-8 -mx-4 -mb-8 flex gap-2 border-t border-border bg-surface p-4 sm:-bottom-6 sm:-mx-6 sm:-mb-6">
              <DialogClose asChild>
                <Button className="flex-1">{pending ? "Updating the list" : `Show ${plural(total, "role")}`}</Button>
              </DialogClose>
              {inUse > 0 && (
                <Button variant="secondary" onClick={() => change({ countries: [], everywhere: false, platforms: [], sponsorship: [], graduation: "any", days: null, group: "all" })}>
                  Clear
                </Button>
              )}
            </div>
          </DialogContent>
        </Dialog>
        <div className="hidden flex-wrap gap-2 lg:flex">
          {MENUS.map(({ label, count, Body }) => (
            <Menu key={label} label={label} count={count(now)}>
              <Body {...groups} />
            </Menu>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <span className="text-text-muted">Sort by</span>
          <Select value={now.sort} onChange={(e) => change({ sort: e.target.value as DiscoverFilters["sort"] })} className="w-auto">
            <option value="fit">Fit</option>
            <option value="newest">Newest</option>
          </Select>
        </label>
      </div>
      <Chips filters={now} change={change} />
      <p role="status" className="sr-only">
        {pending ? "Updating the list" : ""}
      </p>
    </div>
  );
}

const TEXTS = [
  { name: "q", label: "Role" },
  { name: "company", label: "Company" },
  { name: "place", label: "Place" },
] as const;

function SearchFields({ filters, change }: { filters: DiscoverFilters; change: Change }) {
  const inAddress = { q: filters.q, company: filters.company, place: filters.place };
  const [shown, setShown] = useState(inAddress);
  const [values, setValues] = useState(inAddress);
  if (TEXTS.some(({ name }) => shown[name] !== inAddress[name])) {
    setShown(inAddress);
    setValues(inAddress);
  }
  // Without scripts the form still works, and these keep the other choices.
  const others = [...new URL(discoverHref({ ...filters, q: "", company: "", place: "", page: 1 }), "https://app.invalid").searchParams];
  return (
    <form
      method="get"
      action="/jobs/discover"
      role="search"
      aria-label="Search roles"
      className="grid grid-cols-4 items-end gap-x-3 gap-y-2 lg:gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
      onSubmit={(e) => {
        e.preventDefault();
        change({ q: values.q.trim(), company: values.company.trim(), place: values.place.trim() });
      }}
    >
      {others.map(([name, value]) => (
        <input key={`${name} ${value}`} type="hidden" name={name} value={value} />
      ))}
      {TEXTS.map(({ name, label }) => (
        <Field key={name} label={label} className={cn("min-w-0", name === "q" ? "max-lg:col-span-3 max-lg:row-start-1" : "max-lg:col-span-2 max-lg:row-start-2")}>
          <Input type="search" enterKeyHint="search" name={name} value={values[name]} maxLength={100} autoComplete="off" onChange={(e) => setValues({ ...values, [name]: e.target.value })} />
        </Field>
      ))}
      <Button type="submit" className="max-lg:col-start-4 max-lg:row-start-1 max-lg:px-2">
        Search
      </Button>
    </form>
  );
}

function Chips({ filters, change }: { filters: DiscoverFilters; change: Change }) {
  const list = useRef<HTMLUListElement>(null);
  const chips = activeFilters(filters);
  if (!chips.length) return null;
  return (
    <ul ref={list} tabIndex={-1} aria-label="Filters in use" className="flex flex-wrap items-center gap-x-2 outline-none lg:gap-y-2">
      {chips.map(({ label, href, change: part }) => (
        <li key={label} className="max-w-full">
          <Link
            href={href}
            scroll={false}
            className="group flex min-h-11 max-w-full items-center lg:min-h-0"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              // The chip goes away with the focus on it.
              list.current?.focus();
              change(part);
            }}
          >
            <span className="flex min-w-0 items-center gap-1.5 rounded-full border border-border-input bg-surface py-1 pr-2 pl-3 text-sm group-hover:bg-accent-soft">
              <span className="sr-only">Remove filter: </span>
              <span className="min-w-0 truncate">{label}</span>
              <X className="size-4 shrink-0" aria-hidden />
            </span>
          </Link>
        </li>
      ))}
      {chips.length > 1 && (
        <li>
          <Link href="/jobs/discover" className="flex min-h-11 items-center px-2 text-sm font-semibold text-accent-strong underline lg:min-h-8">
            Clear all filters
          </Link>
        </li>
      )}
    </ul>
  );
}

function Menu({ label, count, children }: { label: string; count: number; children: React.ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="secondary" className={cn(count > 0 && "border-accent bg-accent-soft")}>
          {label}
          {count > 0 && (
            <span className="tabular-nums">
              {count}
              <span className="sr-only"> in use</span>
            </span>
          )}
          <ChevronDown aria-hidden />
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="start" sideOffset={6} collisionPadding={16} aria-label={label} className="z-30 max-h-[min(28rem,var(--radix-popover-content-available-height))] w-80 overflow-y-auto rounded-lg border border-border-input bg-surface p-3">
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

type Option = { value: string; label: string; note?: string };
function Choices({ type, legend, options, chosen, onChoose, wide }: { type: "checkbox" | "radio"; legend: string; options: Option[]; chosen: string[]; onChoose: (value: string) => void; /** One under the other, for long names. */ wide?: boolean }) {
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className={cn("grid gap-x-3", !wide && "grid-cols-2")}>
        {options.map(({ value, label, note }) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm lg:min-h-8">
            <input type={type} name={name} checked={chosen.includes(value)} onChange={() => onChoose(value)} className="size-5 shrink-0 accent-accent lg:size-4" />
            <span className="min-w-0 break-words">
              {label}
              {note && <span className="text-text-muted"> {note}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Body = Pick<Props, "counts" | "targets" | "hasGraduation"> & { filters: DiscoverFilters; change: Change };

function Countries({ filters, change, targets }: Body) {
  const first = MARKET_KEYS.filter((c) => targets.includes(c) || COMMON.includes(c) || filters.countries.includes(c));
  const rest = MARKET_KEYS.filter((c) => !first.includes(c));
  const options = (keys: Market[]) => keys.map((c) => ({ value: c, label: MARKETS[c] }));
  const list = (legend: string, keys: Market[]) => <Choices type="checkbox" legend={legend} options={options(keys)} chosen={filters.countries} onChoose={(c) => change({ countries: toggled(filters.countries, c), everywhere: false })} />;
  return (
    <div className="flex flex-col gap-1">
      <Choices
        type="radio"
        legend="Where"
        wide
        options={[...(targets.length ? [{ value: "mine", label: "My target countries" }] : []), { value: "all", label: "Any country" }]}
        chosen={filters.countries.length ? [] : [filters.everywhere || !targets.length ? "all" : "mine"]}
        onChoose={(v) => change({ countries: [], everywhere: v === "all" && targets.length > 0 })}
      />
      <div className="border-t border-border pt-1">{list("Countries", first)}</div>
      <details>
        <summary className="min-h-11 py-3 text-sm font-semibold text-accent-strong lg:min-h-8 lg:py-1.5">More countries</summary>
        {list("More countries", rest)}
      </details>
    </div>
  );
}

const Sources = ({ filters, change }: Body) => (
  <Choices type="checkbox" legend="Source" options={PLATFORMS.map((p) => ({ value: p, label: PLATFORM_LABELS[p] }))} chosen={filters.platforms} onChoose={(p) => change({ platforms: toggled<string>(filters.platforms, p) as DiscoverFilters["platforms"] })} />
);

const Sponsorship = ({ filters, change }: Body) => (
  <Choices
    type="checkbox"
    legend="Sponsorship"
    wide
    options={SPONSORSHIP_CLASSES.map((c) => ({ value: c, label: SPONSORSHIP_CLASS_LABELS[c] }))}
    chosen={filters.sponsorship}
    onChoose={(c) => change({ sponsorship: toggled<string>(filters.sponsorship, c) as DiscoverFilters["sponsorship"] })}
  />
);

function Graduation({ filters, change, hasGraduation }: Body) {
  const note = useId();
  const on = filters.graduation === "fits";
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label className={cn("flex min-h-11 items-center gap-2.5 lg:min-h-8", hasGraduation || on ? "cursor-pointer" : "text-text-muted")}>
        <input type="checkbox" checked={on} disabled={!hasGraduation && !on} aria-describedby={note} onChange={() => change({ graduation: on ? "any" : "fits" })} className="size-5 shrink-0 accent-accent lg:size-4" />
        Fits my graduation date
      </label>
      <p id={note} className="text-text-muted">
        {hasGraduation ? "Hides roles whose stated window or level rules you out. Roles that do not state one stay." : "Your profile has no graduation month, so there is nothing to compare with."}
      </p>
      {!hasGraduation && (
        <Link href="/settings" className="inline-flex min-h-11 items-center self-start font-semibold text-accent-strong underline lg:min-h-8">
          Add your graduation month
        </Link>
      )}
    </div>
  );
}

const Posted = ({ filters, change }: Body) => (
  <Choices type="radio" legend="Posted" wide options={[{ value: "", label: "Any time" }, ...RECENCY.map((n) => ({ value: String(n), label: `Last ${n} days` }))]} chosen={[String(filters.days ?? "")]} onChoose={(d) => change({ days: d ? Number(d) : null })} />
);

const Group = ({ filters, change, counts }: Body) => (
  <Choices type="radio" legend="Group" wide options={[{ value: "all", label: "Every group" }, ...GROUP_KEYS.map((g) => ({ value: g, label: GROUPS[g].label, note: `(${counts[g]})` }))]} chosen={[filters.group]} onChoose={(g) => change({ group: g as DiscoverFilters["group"] })} />
);

const MENUS: { label: string; count: (f: DiscoverFilters) => number; Body: (props: Body) => React.ReactNode }[] = [
  { label: "Country", count: (f) => f.countries.length || Number(f.everywhere), Body: Countries },
  { label: "Sponsorship", count: (f) => f.sponsorship.length, Body: Sponsorship },
  { label: "Source", count: (f) => f.platforms.length, Body: Sources },
  { label: "Graduation", count: (f) => Number(f.graduation === "fits"), Body: Graduation },
  { label: "Posted", count: (f) => Number(f.days !== null), Body: Posted },
  { label: "Group", count: (f) => Number(f.group !== "all"), Body: Group },
];
