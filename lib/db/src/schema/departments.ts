import { pgTable, serial, text, integer, jsonb, timestamp } from "drizzle-orm/pg-core";
import { companies } from "./companies";

export const departments = pgTable("departments", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  icon: text("icon"),
  color: text("color"),
  description: text("description"),
  permissions: jsonb("permissions"),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
