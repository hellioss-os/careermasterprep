"use server";
import { revalidatePath } from "next/cache";
import { userAction } from "@/lib/action";
import type { CurrentUser } from "@/lib/auth/user";
import { createVersionSchema, editDocumentSchema, idSchema, saveVersionSchema, suggestEditsSchema } from "@/lib/cv/schemas";
import * as core from "./core";

const cvUser = (user: CurrentUser): core.CvUser => ({ id: user.id, email: user.email, timeZone: user.profile.timeZone, fullName: user.profile.fullName });

export const createCvVersion = userAction(createVersionSchema, async function createCvVersion(input, user) {
  const id = await core.createVersion(cvUser(user), input);
  revalidatePath("/cv");
  return { id };
});

export const saveCvVersion = userAction(saveVersionSchema, async function saveCvVersion(input, user) {
  const saved = await core.saveVersion(user, input);
  revalidatePath("/cv");
  return saved;
});

export const deleteCvVersion = userAction(idSchema, async function deleteCvVersion({ id }, user) {
  await core.deleteVersion(user, id);
  revalidatePath("/cv");
  revalidatePath("/applications");
  return null;
});

export const suggestFactsFromDocument = userAction(idSchema, async function suggestFactsFromDocument({ id }, user) {
  const result = await core.suggestFacts(user, id);
  revalidatePath("/profile");
  return result;
});

export const editDocumentText = userAction(editDocumentSchema, async function editDocumentText({ id, edits }, user) {
  const result = await core.editDocument(user, id, edits);
  revalidatePath("/cv");
  return result;
});

export const suggestCvWording = userAction(suggestEditsSchema, async function suggestCvWording({ versionId, content }, user) {
  return core.suggestEdits(cvUser(user), versionId, content);
});
