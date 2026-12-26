import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-accent text-on-accent hover:bg-accent-strong",
        secondary: "border border-border-input bg-surface text-text hover:bg-accent-soft",
        ghost: "text-accent-strong hover:bg-accent-soft",
        danger: "bg-danger text-on-accent hover:opacity-90",
      },
      // 44px tall on touch screens, tighter with a mouse.
      size: { md: "min-h-11 px-4 lg:min-h-10", sm: "min-h-11 px-3 lg:min-h-8", icon: "size-11 lg:size-10" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean; pending?: boolean };

/** `pending` disables the button and says so. Use asChild to style a Link. */
export function Button({ className, variant, size, asChild, pending, disabled, type, ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      className={cn(buttonVariants({ variant, size }), className)}
      {...(asChild ? {} : { type: type ?? "button", disabled: disabled || pending, "aria-busy": pending || undefined })}
      {...props}
    />
  );
}
