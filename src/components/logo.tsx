import { cn } from "@/lib/utils";

/** An M drawn as a trajectory: it dips, then ends higher than it began. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="#25406d" />
      <path d="M6.5 23.5 12 14l5 6.5 6.2-11" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24.6" cy="7.6" r="3" fill="#6ea0ff" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-title text-lg font-semibold">MasterPrep</span>
    </span>
  );
}
