import { defineConfig } from "drizzle-kit";

// Generates SQL only. Migrations are applied by scripts/migrate.ts, never by "push".
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  schemaFilter: ["public"],
});
