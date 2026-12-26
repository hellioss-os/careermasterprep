"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { userAction } from "@/lib/action";
import type { CurrentUser } from "@/lib/auth/user";
import {
  applicationIdSchema,
  correctStageSchema,
  doneSchema,
  editApplicationSchema,
  linkCvSchema,
  moveStageSchema,
  newApplicationSchema,
  nextActionSchema,
} from "./schemas";
import * as service from "./service";

const actor = (user: CurrentUser) => ({ id: user.id, timeZone: user.profile.timeZone });

function refresh() {
  revalidatePath("/applications", "layout");
  revalidatePath("/dashboard");
}

export const createApplication = userAction(newApplicationSchema, async function createApplication(input, user) {
  const id = await service.addApplication(actor(user), input);
  refresh();
  redirect(`/applications/${id}`);
});

export const editApplication = userAction(editApplicationSchema, async function editApplication(input, user) {
  await service.editApplication(actor(user), input);
  refresh();
  redirect(`/applications/${input.id}`);
});

export const setNextAction = userAction(nextActionSchema, async function setNextAction(input, user) {
  await service.setNextAction(actor(user), input);
  refresh();
});

export const completeNextAction = userAction(doneSchema, async function completeNextAction(input, user) {
  await service.completeNextAction(actor(user), input);
  refresh();
});

export const moveStage = userAction(moveStageSchema, async function moveStage(input, user) {
  await service.moveStage(actor(user), input);
  refresh();
});

export const correctStage = userAction(correctStageSchema, async function correctStage(input, user) {
  await service.correctStage(actor(user), input);
  refresh();
});

export const linkCv = userAction(linkCvSchema, async function linkCv(input, user) {
  await service.linkCv(actor(user), input);
  refresh();
});

export const deleteApplication = userAction(applicationIdSchema, async function deleteApplication({ id }, user) {
  await service.deleteApplication(actor(user), id);
  refresh();
  revalidatePath("/jobs", "layout");
  redirect("/applications");
});
