"use client";
import { Briefcase, ClipboardList, FileText, House, ListChecks, MessagesSquare, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

/** `area` is the part of the site an item stands for, when that is wider than the page it opens. */
type Item = { href: string; area?: string; label: string; short?: string; icon: typeof House };
const main: Item[] = [
  { href: "/dashboard", label: "Home", icon: House },
  { href: "/jobs/discover", area: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/applications", label: "Applications", short: "Applied", icon: ClipboardList },
  { href: "/cv", label: "CV", icon: FileText },
  { href: "/interview", label: "Interview", icon: MessagesSquare },
];
const more: Item[] = [
  { href: "/assessments", label: "Assessments", icon: ListChecks },
  { href: "/profile", label: "Career facts", icon: UserRound },
  { href: "/settings", label: "Settings", icon: Settings },
];

const useIsActive = () => {
  const path = usePathname();
  return (href: string) => path === href || path.startsWith(`${href}/`);
};

export function SideNav() {
  const isActive = useIsActive();
  const item = ({ href, area = href, label, icon: Icon }: Item) => (
    <li key={href}>
      <Link
        href={href}
        aria-current={isActive(area) ? "page" : undefined}
        className={cn(
          "flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-semibold hover:bg-nav-active hover:text-white",
          isActive(area) && "bg-nav-active text-white",
        )}
      >
        <Icon className="size-5" aria-hidden />
        {label}
      </Link>
    </li>
  );
  return (
    <nav aria-label="Main" className="flex flex-1 flex-col justify-between gap-6">
      <ul className="flex flex-col gap-1">{main.map(item)}</ul>
      <ul className="flex flex-col gap-1">{more.map(item)}</ul>
    </nav>
  );
}

export function BottomNav() {
  const isActive = useIsActive();
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {main.map(({ href, area = href, label, short, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={isActive(area) ? "page" : undefined}
              className={cn("flex min-h-14 flex-col items-center justify-center gap-1 text-xs", isActive(area) ? "font-semibold text-accent-strong" : "text-text-muted")}
            >
              <Icon className="size-5" aria-hidden />
              {short ?? label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function MoreLinks({ onNavigate }: { onNavigate: () => void }) {
  return (
    <ul>
      {more.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link href={href} onClick={onNavigate} className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold hover:bg-bg">
            <Icon className="size-5 text-text-muted" aria-hidden />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
