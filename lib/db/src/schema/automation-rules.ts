import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { companies } from "./companies";

export const automationRules = pgTable("automation_rules", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  description: text("description"),
  trigger_type: text("trigger_type").notNull(),
  conditions: jsonb("conditions").default({}).notNull(),
  actions: jsonb("actions").default({}).notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  priority: integer("priority").default(0).notNull(),
  created_by: integer("created_by"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});
