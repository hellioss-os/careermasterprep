"use server";
import { revalidatePath } from "next/cache";
import { userAction } from "@/lib/action";
import type { CurrentUser } from "@/lib/auth/user";
import { createVersionSchema, editDocumentSchema, idSchema, restoreSchema, revisionSchema, saveVersionSchema, suggestEditsSchema, tailorSchema } from "@/lib/cv/schemas";
import * as core from "./core";
import { createTailoredCv } from "./tailor";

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

export const tailorCv = userAction(tailorSchema, async function tailorCv(input, user) {
  const made = await createTailoredCv(cvUser(user), input);
  revalidatePath("/cv");
  return made;
});

export const previewCvRevision = userAction(revisionSchema, async function previewCvRevision({ id, revisionId }, user) {
  const { content, template } = await core.getRevision(user, id, revisionId);
  return { id: revisionId, content, template };
});

export const restoreCvRevision = userAction(restoreSchema, async function restoreCvRevision(input, user) {
  const saved = await core.restoreRevision(user, input);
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
