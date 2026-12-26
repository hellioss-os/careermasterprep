import "server-only";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { applicationEvents, applications, db, messages } from "@/db";
import { todayIn } from "@/lib/dates";
import { STAGE_LABELS } from "@/lib/domain/stages";
import { UserError } from "@/lib/errors";
import { canSuggest, classifyMessage } from "@/lib/messages/classify";
import { changeStage, getOwnedApplication } from "@/server/applications/core";
import { checkSubmittedOn } from "@/server/applications/service";
import type { approveSuggestionSchema, newMessageSchema } from "./schemas";

type Actor = { id: string; timeZone: string };
const owned = (userId: string, id: string) => and(eq(messages.id, id), eq(messages.userId, userId));

/** Saves a pasted message, and a stage suggestion when fixed phrases point to one. Changes no stage. */
export async function addMessage(user: Actor, input: z.output<typeof newMessageSchema>) {
  if (input.receivedOn && input.receivedOn > todayIn(user.timeZone)) throw new UserError("The date received cannot be in the future.");
  const application = await getOwnedApplication(user.id, input.applicationId);
  if (!application) throw new UserError("That application no longer exists.");
  const suggestion = classifyMessage(input, application.stage);
  const id = crypto.randomUUID();
  await db().batch([
    db()
      .insert(messages)
      .values({
        ...input,
        id,
        userId: user.id,
        suggestedStage: suggestion?.stage,
        suggestionQuote: suggestion?.quote,
        suggestionConfidence: suggestion?.confidence,
        suggestionStatus: suggestion ? "pending" : "none",
      }),
    db().insert(applicationEvents).values({ userId: user.id, applicationId: input.applicationId, type: "message", messageId: id }),
    db()
      .update(applications)
      .set({ updatedAt: new Date() })
      .where(and(eq(applications.id, input.applicationId), eq(applications.userId, user.id))),
  ]);
  return id;
}

export async function approveSuggestion(user: Actor, { id, from, submittedByMe, submittedOn }: z.output<typeof approveSuggestionSchema>) {
  const [message] = await db().select().from(messages).where(owned(user.id, id));
  if (!message?.applicationId || !message.suggestedStage) throw new UserError("That suggestion no longer exists.");
  if (message.suggestionStatus !== "pending") throw new UserError("You have already answered this suggestion. Reload the page to see the latest.");
  const to = message.suggestedStage;
  if (!canSuggest(from, to)) {
    throw new UserError(`This application is already at ${STAGE_LABELS[from]}, so the suggestion no longer applies.`);
  }
  if (to === "submitted" && !submittedByMe) throw new UserError("Confirm that you submitted it yourself. MasterPrep does not submit applications.");
  checkSubmittedOn(user, submittedOn ?? null);
  // The move comes first: changeStage lets only one of two clicks through. If the second write fails, the
  // suggestion stays pending but can no longer apply, because the stage has already moved.
  await changeStage(user, { applicationId: message.applicationId, from, to, messageId: id, submittedOn: to === "submitted" ? submittedOn : undefined });
  await db().update(messages).set({ suggestionStatus: "accepted" }).where(owned(user.id, id));
}

export async function dismissSuggestion(user: Actor, id: string) {
  const rows = await db()
    .update(messages)
    .set({ suggestionStatus: "dismissed" })
    .where(and(owned(user.id, id), eq(messages.suggestionStatus, "pending")))
    .returning({ id: messages.id });
  if (rows.length === 0) throw new UserError("You have already answered this suggestion. Reload the page to see the latest.");
}

export async function deleteMessage(user: Actor, id: string) {
  const rows = await db().delete(messages).where(owned(user.id, id)).returning({ id: messages.id });
  if (rows.length === 0) throw new UserError("That message no longer exists.");
}
