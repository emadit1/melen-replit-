import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL, ensure the database is provisioned");
}

/**
 * مسار نسبي من مجلد `lib/db` (حيث يُنفَّذ `pnpm push`).
 * لا تستخدم `index.ts` وحده — drizzle-kit لا يستخرج الجداول منه.
 */
export default defineConfig({
  schema: "./src/schema/*.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
