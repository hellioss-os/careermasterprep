import "server-only";
import { eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, profiles, type Profile } from "@/db";
import { auth } from "./server";

export type CurrentUser = { id: string; email: string; profile: Profile };

/** The signed-in person, or null. Creates their profile on first use. Runs once per request. */
export const getUser = cache(async (): Promise<CurrentUser | null> => {
  const { data } = await auth().getSession();
  const user = data?.user;
  if (!user) return null;
  const find = () => db().select().from(profiles).where(eq(profiles.userId, user.id)).limit(1);
  let [profile] = await find();
  if (!profile) {
    // The session cookie is trusted for a few minutes without asking the auth service, so another device can
    // still show up after its account was deleted. Only a person who still exists gets a profile.
    await db().execute(sql`
      insert into ${profiles} (user_id, full_name)
      select id, coalesce(name, '') from neon_auth."user" where id = ${user.id}
      on conflict do nothing
    `);
    [profile] = await find();
  }
  if (!profile) return null;
  return { id: user.id, email: user.email, profile };
});

/** For pages and server actions. Every one of them must call this: the proxy is not the check. */
export async function requireUser(): Promise<CurrentUser> {
  return (await getUser()) ?? redirect("/auth/sign-in");
}
