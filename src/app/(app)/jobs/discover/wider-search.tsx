"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/action";
import { plural } from "@/lib/utils";
import type { WiderResult } from "./source";

const OFFLINE = "Could not reach the server. Check your connection and try again.";

/** Asks the search index for the words in the search box. A request of its own, so nothing else on the page waits for it. */
export function WiderSearch({ role, country, place }: { role: string; country: string | null; /** The country in words. */ place: string | null }) {
  const router = useRouter();
  const [answer, setAnswer] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [, refresh] = useTransition();
  if (role.length < 2) return <p className="text-sm text-text-muted">Looking for something else? Type a role in the search box, and you can then search wider for it.</p>;

  async function search() {
    setSearching(true);
    setAnswer(null);
    const result = await fetch("/jobs/discover/wider", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ role, country }) })
      .then((r) => r.json() as Promise<ActionResult<WiderResult>>)
      .catch((): ActionResult<WiderResult> => ({ ok: false, error: OFFLINE }));
    setSearching(false);
    if (!result.ok) return setAnswer(result.error);
    if (result.data.status !== "done") return setAnswer(result.data.message);
    const { found, added } = result.data;
    setAnswer(
      !found
        ? "The search index named no role for these words."
        : added
          ? `${plural(added, "new role")} found and added to what the app has read. Your filters still decide what is shown here.`
          : `${plural(found, "role")} found, and the app had read ${found === 1 ? "it" : "them"} before.`,
    );
    if (added) refresh(() => router.refresh());
  }

  const what = `“${role}”${place ? ` in ${place}` : ""}`;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button variant="secondary" size="sm" className="max-w-full min-w-0 shrink whitespace-normal" pending={searching} onClick={search}>
        <span className="min-w-0 break-words">{searching ? "Searching wider" : `Search wider for ${what}`}</span>
      </Button>
      <p role="status" className="min-w-0 text-sm break-words text-text-muted">
        {searching ? "This can take a minute. You can go on using the page." : (answer ?? "Sends these words to a search service, Firecrawl, without your name.")}
      </p>
    </div>
  );
}
