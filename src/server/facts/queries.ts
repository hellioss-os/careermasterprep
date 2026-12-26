import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { careerFacts, db, type CareerFact } from "@/db";

/** The only facts a CV, fit score or AI prompt may use. */
export function listConfirmedFacts(userId: string): Promise<CareerFact[]> {
  return db()
    .select()
    .from(careerFacts)
    .where(and(eq(careerFacts.userId, userId), eq(careerFacts.status, "confirmed")))
    .orderBy(careerFacts.kind, desc(careerFacts.createdAt));
}
