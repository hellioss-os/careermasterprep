/**
 * Applies ./drizzle migrations over HTTPS.
 *
 *   npm run db:migrate -- --expect <text in the database host>
 *
 * --expect is required so a migration cannot land on the wrong branch by accident. Each migration and the note that
 * it ran are one transaction, so an interruption leaves the database as it was.
 */
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";
import { readMigrationFiles } from "drizzle-orm/migrator";

dotenv.config({ path: ".env.local", quiet: true });

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error("Set DATABASE_URL_UNPOOLED or DATABASE_URL.");
const host = new URL(url).hostname;
const option = (name: string) => {
  const at = process.argv.indexOf(name);
  return at > 0 ? process.argv[at + 1] : undefined;
};
const expected = option("--expect");
if (!expected || !host.includes(expected)) {
  console.error(`Refusing to migrate ${host}. Pass --expect with part of that host name to confirm it.`);
  process.exit(1);
}

const sql = neon(url);
await sql`create schema if not exists drizzle`;
await sql`create table if not exists drizzle.__drizzle_migrations (id serial primary key, hash text not null, created_at bigint)`;
const [last] = await sql`select created_at from drizzle.__drizzle_migrations order by created_at desc limit 1`;
const waiting = readMigrationFiles({ migrationsFolder: option("--folder") ?? "./drizzle" }).filter((m) => !last || Number(last.created_at) < m.folderMillis);
for (const migration of waiting) {
  const statements = migration.sql.filter((s) => s.trim());
  await sql.transaction([...statements.map((s) => sql.query(s)), sql`insert into drizzle.__drizzle_migrations (hash, created_at) values (${migration.hash}, ${migration.folderMillis})`]);
  console.log(`Applied ${statements.length} statements in one transaction`);
}
console.log(waiting.length ? `${host} is up to date` : `Nothing to apply, ${host} is up to date`);
