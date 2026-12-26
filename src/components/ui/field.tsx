"use client";
import { createContext, useContext, useId } from "react";
import { cn } from "@/lib/utils";

const control =
  "w-full rounded-md border border-border-input bg-surface px-3 text-base text-text aria-invalid:border-danger disabled:opacity-60 lg:text-sm";

const FieldContext = createContext<{ id: string; describedBy?: string; invalid: boolean } | null>(null);

/** Label, control, hint and error, wired together for screen readers. */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string | string[];
  className?: string;
  children: React.ReactNode;
}) {
  const id = useId();
  const message = Array.isArray(error) ? error[0] : error;
  const describedBy = [hint && `${id}-hint`, message && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <FieldContext value={{ id, describedBy, invalid: Boolean(message) }}>
      <div className={cn("flex flex-col gap-1.5", className)}>
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {children}
        {hint && (
          <p id={`${id}-hint`} className="text-xs text-text-muted">
            {hint}
          </p>
        )}
        {message && (
          <p id={`${id}-error`} className="text-sm text-danger">
            {message}
          </p>
        )}
      </div>
    </FieldContext>
  );
}

function useControl() {
  const field = useContext(FieldContext);
  return field ? { id: field.id, "aria-describedby": field.describedBy, "aria-invalid": field.invalid || undefined } : {};
}

export function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input {...useControl()} className={cn(control, "h-11 lg:h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea {...useControl()} className={cn(control, "min-h-24 py-2", className)} {...props} />;
}

export function Select({ className, ...props }: React.ComponentProps<"select">) {
  return <select {...useControl()} className={cn(control, "h-11 lg:h-10", className)} {...props} />;
}
