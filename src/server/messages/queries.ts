import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, messages } from "@/db";

export const listMessages = (userId: string, applicationId: string) =>
  db()
    .select()
    .from(messages)
    .where(and(eq(messages.applicationId, applicationId), eq(messages.userId, userId)))
    .orderBy(sql`${messages.receivedOn} desc nulls last`, desc(messages.createdAt));
