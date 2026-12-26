import { cn } from "@/lib/utils";

const tones = {
  neutral: "bg-bg text-text-muted border-border",
  info: "bg-accent-soft text-accent-strong border-transparent",
  success: "bg-success-soft text-success border-transparent",
  warning: "bg-warning-soft text-warning border-transparent",
  danger: "bg-danger-soft text-danger border-transparent",
} as const;
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", className, ...props }: React.ComponentProps<"span"> & { tone?: Tone }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-xs font-semibold whitespace-nowrap", tones[tone], className)} {...props} />;
}

/** Shown on every record made by "Load sample data". */
export function SampleBadge() {
  return <Badge title="Made-up example data, not a real job or application">Sample</Badge>;
}

const ENGINES = {
  rules: { label: "Rule-based check", title: "Worked out by fixed rules in this app. No AI was used." },
  ai: { label: "AI", title: "Written by an AI model. Check it before you rely on it." },
  demo: { label: "Demo, not AI", title: "A fixed, made-up example that shows how this will look. No AI was used." },
} as const;

/** Every assessment, suggestion or score must carry this, so nothing passes for AI that is not. */
export function EngineBadge({ engine, model }: { engine: keyof typeof ENGINES; model?: string | null }) {
  const { label, title } = ENGINES[engine];
  return (
    <Badge tone={engine === "ai" ? "info" : engine === "demo" ? "warning" : "neutral"} title={title}>
      {engine === "ai" && model ? `AI (${model})` : label}
    </Badge>
  );
}
