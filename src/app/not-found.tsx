import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[70dvh] max-w-md flex-col items-start justify-center gap-4 p-6">
      <h1 className="font-title text-2xl font-semibold">This page does not exist</h1>
      <p className="text-text-muted">It may have been deleted, or it belongs to another account.</p>
      <Button asChild>
        <Link href="/dashboard">Go to your dashboard</Link>
      </Button>
    </main>
  );
}
