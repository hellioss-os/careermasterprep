import "server-only";
import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { env } from "@/lib/env";
import * as schema from "./schema";

let instance: NeonHttpDatabase<typeof schema> | undefined;

/**
 * Neon over HTTPS: no connection to keep alive between serverless requests.
 * There are no interactive transactions. Use `db().batch([...])`, which runs its statements in one
 * transaction, and create ids with crypto.randomUUID() so later statements can refer to earlier ones.
 */
export function db() {
  instance ??= drizzle(neon(env().DATABASE_URL), { schema });
  return instance;
}

export * from "./schema";
