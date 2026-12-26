/**
 * Applies ./drizzle migrations over HTTPS.
 *
 *   npm run db:migrate -- --expect <text in the database host>
 *
 * --expect is required so a migration cannot land on the wrong branch by accident.
 */
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";
import { drizzle } from "drizzle-orm/neon-http";
import { migrate } from "drizzle-orm/neon-http/migrator";

dotenv.config({ path: ".env.local", quiet: true });

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL_UNPOOLED or DATABASE_URL.");
const host = new URL(url).hostname;
const flag = process.argv.indexOf("--expect");
const expected = flag > 0 ? process.argv[flag + 1] : undefined;
if (!expected || !host.includes(expected)) {
  console.error(`Refusing to migrate ${host}. Pass --expect with part of that host name to confirm it.`);
  process.exit(1);
}
await migrate(drizzle(neon(url)), { migrationsFolder: "./drizzle" });
console.log(`Migrations applied to ${host}`);
