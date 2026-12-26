import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/user";
import { getAttemptView } from "@/server/assessments/attempts";
import { Player } from "./player";
import { Review } from "./review";

export const metadata: Metadata = { title: "Assessment" };

export default async function AttemptPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const [user, { attemptId }] = await Promise.all([requireUser(), params]);
  if (!z.uuid().safeParse(attemptId).success) notFound();
  const attempt = await getAttemptView(user.id, attemptId);
  if (!attempt) notFound();
  return attempt.status === "active" ? <Player key={attempt.id} attempt={attempt} /> : <Review attempt={attempt} />;
}
