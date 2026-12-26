import { cn } from "@/lib/utils";

/**
 * Every main screen opens with an action title: one sentence that says what the data means today,
 * worked out from real records, the way a consulting slide does. Not a label such as "Dashboard".
 */
export function PageHeader({ title, lead, actions }: { title: string; lead?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex max-w-2xl flex-col gap-2">
        <h1 className="font-title text-2xl font-semibold lg:text-3xl">{title}</h1>
        {lead && <div className="text-base text-text-muted">{lead}</div>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

/**
 * A panel laid out like a slide exhibit: heading, body, and a line saying where the content comes from.
 * Pass `source` whenever the body states something as fact.
 */
export function Exhibit({
  title,
  source,
  actions,
  flush,
  className,
  children,
}: {
  title: string;
  source?: React.ReactNode;
  actions?: React.ReactNode;
  /** No padding around the body, for lists and tables that run edge to edge. */
  flush?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-lg border border-border bg-surface", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2 lg:px-6">
        <h2 className="text-base font-semibold">{title}</h2>
        {actions}
      </div>
      <div className={cn("min-w-0 flex-1", !flush && "px-4 pb-4 lg:px-6")}>{children}</div>
      {source && <p className="border-t border-border px-4 py-2 text-xs text-text-muted lg:px-6">Source: {source}</p>}
    </section>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 py-6">
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="max-w-prose text-sm text-text-muted">{children}</div>}
      {action}
    </div>
  );
}

const noticeTones = {
  info: "border-accent bg-accent-soft",
  warning: "border-warning bg-warning-soft",
  danger: "border-danger bg-danger-soft",
  success: "border-success bg-success-soft",
} as const;

export function Notice({ tone = "info", title, children, className }: { tone?: keyof typeof noticeTones; title?: string; children?: React.ReactNode; className?: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-md border-l-4 px-4 py-3 text-sm", noticeTones[tone], className)}>
      {title && <p className="font-semibold">{title}</p>}
      {children}
    </div>
  );
}
