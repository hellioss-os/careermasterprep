"use server";
import { revalidatePath } from "next/cache";
import { userAction } from "@/lib/action";
import type { CurrentUser } from "@/lib/auth/user";
import { approveSuggestionSchema, messageIdSchema, newMessageSchema } from "./schemas";
import * as service from "./service";

const actor = (user: CurrentUser) => ({ id: user.id, timeZone: user.profile.timeZone });

function refresh() {
  revalidatePath("/applications", "layout");
  revalidatePath("/dashboard");
}

export const addMessage = userAction(newMessageSchema, async function addMessage(input, user) {
  await service.addMessage(actor(user), input);
  refresh();
});

export const approveSuggestion = userAction(approveSuggestionSchema, async function approveSuggestion(input, user) {
  await service.approveSuggestion(actor(user), input);
  refresh();
});

export const dismissSuggestion = userAction(messageIdSchema, async function dismissSuggestion({ id }, user) {
  await service.dismissSuggestion(actor(user), id);
  refresh();
});

export const deleteMessage = userAction(messageIdSchema, async function deleteMessage({ id }, user) {
  await service.deleteMessage(actor(user), id);
  refresh();
});
