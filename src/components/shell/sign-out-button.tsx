"use client";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth/client";

export function SignOutButton({ className }: { className?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="ghost"
      className={className}
      pending={pending}
      onClick={async () => {
        setPending(true);
        await authClient.signOut();
        // A full load drops every page the router has kept in memory.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/auth/sign-in");
      }}
    >
      <LogOut aria-hidden />
      Sign out
    </Button>
  );
}
