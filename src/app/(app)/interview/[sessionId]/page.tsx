import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { getSessionResults, getSessionView } from "@/server/interview/sessions";
import { Results } from "./results";
import { Room } from "./room";

export const metadata: Metadata = { title: "Interview" };

export default async function SessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const [user, { sessionId }] = await Promise.all([requireUser(), params]);
  if (!z.uuid().safeParse(sessionId).success) notFound();
  const [view, results] = await Promise.all([getSessionView(user.id, sessionId), getSessionResults(user.id, sessionId)]);
  if (!view) notFound();
  if (results && !view.active) return <Results view={view} results={results} />;
  const provenance = view.kind === "case" ? "An original fictional case by MasterPrep, not from any firm." : "Original questions by MasterPrep, not from any firm.";
  return <Room key={view.id} initial={view} provenance={provenance} />;
}
