"use server";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { careerFacts, db, profiles } from "@/db";
import { userAction } from "@/lib/action";
import { UserError } from "@/lib/errors";
import { factSchema, preferencesSchema } from "@/lib/profile/schemas";

export const savePreferences = userAction(preferencesSchema, async function savePreferences(input, user) {
  await db()
    .update(profiles)
    .set({ ...input, onboardedAt: user.profile.onboardedAt ?? new Date() })
    .where(eq(profiles.userId, user.id));
  revalidatePath("/", "layout");
  return null;
});

export const skipOnboarding = userAction(z.null(), async function skipOnboarding(_input, user) {
  await db().update(profiles).set({ onboardedAt: new Date() }).where(eq(profiles.userId, user.id));
  revalidatePath("/", "layout");
  return null;
});

/** Saving a fact, new or edited, is the person confirming it. */
export const saveFact = userAction(factSchema, async function saveFact({ id, ...fact }, user) {
  if (id) {
    const changed = await db()
      .update(careerFacts)
      .set({ ...fact, status: "confirmed" })
      .where(and(eq(careerFacts.id, id), eq(careerFacts.userId, user.id)))
      .returning({ id: careerFacts.id });
    if (!changed.length) throw new UserError("That fact no longer exists.");
  } else {
    await db()
      .insert(careerFacts)
      .values({ ...fact, userId: user.id, status: "confirmed" });
  }
  revalidatePath("/profile");
  return null;
});

export const reviewFact = userAction(
  z.object({ id: z.uuid(), status: z.enum(["confirmed", "rejected"]) }),
  async function reviewFact({ id, status }, user) {
    const changed = await db()
      .update(careerFacts)
      .set({ status })
      .where(and(eq(careerFacts.id, id), eq(careerFacts.userId, user.id), eq(careerFacts.status, "suggested")))
      .returning({ id: careerFacts.id });
    if (!changed.length) throw new UserError("That suggestion has already been reviewed.");
    revalidatePath("/profile");
    return null;
  },
);

export const deleteFact = userAction(z.object({ id: z.uuid() }), async function deleteFact({ id }, user) {
  const gone = await db()
    .delete(careerFacts)
    .where(and(eq(careerFacts.id, id), eq(careerFacts.userId, user.id)))
    .returning({ id: careerFacts.id });
  if (!gone.length) throw new UserError("That fact no longer exists.");
  revalidatePath("/profile");
  return null;
});
