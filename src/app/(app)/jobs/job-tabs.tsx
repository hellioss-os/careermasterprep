import Link from "next/link";
import { cn } from "@/lib/utils";

const TABS = { discover: ["/jobs/discover", "Discover"], mine: ["/jobs", "My jobs"], prepare: ["/prepare", "Prepare"] } as const;

export function JobTabs({ current }: { current: keyof typeof TABS }) {
  return (
    <nav aria-label="Job lists" className="flex gap-1 self-start rounded-md border border-border-input bg-surface p-1">
      {Object.entries(TABS).map(([key, [href, label]]) => (
        <Link
          key={key}
          href={href}
          aria-current={key === current ? "page" : undefined}
          className={cn("flex min-h-11 items-center rounded-sm px-4 text-sm font-semibold lg:min-h-9", key === current ? "bg-accent-soft text-accent-strong" : "text-text-muted hover:bg-bg")}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
