import type { Metadata } from "next";
import { Logo } from "@/components/logo";

export const metadata: Metadata = { title: "Offline" };
export const dynamic = "force-static";

export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 p-6">
      <Logo />
      <h1 className="font-title text-2xl font-semibold">You are offline</h1>
      <p className="text-text-muted">Your data is safe on the server. Reconnect, then reload this page.</p>
    </main>
  );
}
