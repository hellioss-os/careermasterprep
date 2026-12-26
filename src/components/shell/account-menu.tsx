"use client";
import { Menu } from "lucide-react";
import { Popover } from "radix-ui";
import { useState } from "react";
import { MoreLinks } from "./nav";
import { SignOutButton } from "./sign-out-button";

/** Small screens only. Everything here is in the sidebar on wide screens. */
export function AccountMenu({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger aria-label="Open menu" className="flex size-11 items-center justify-center rounded-md hover:bg-nav-active">
        <Menu className="size-6" aria-hidden />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={6} className="z-40 w-64 rounded-lg border border-border bg-surface p-2 text-text shadow-lg">
          <p className="truncate px-3 py-2 text-xs text-text-muted">{email}</p>
          <MoreLinks onNavigate={() => setOpen(false)} />
          <SignOutButton className="w-full justify-start px-3 text-text hover:bg-bg" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
