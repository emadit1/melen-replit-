import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { companies } from "./companies";

export const aiProviderConfigs = pgTable("ai_provider_configs", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  provider: text("provider").notNull(),
  api_key_encrypted: text("api_key_encrypted"),
  is_enabled: boolean("is_enabled").notNull().default(false),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

export const aiTaskConfigs = pgTable("ai_task_configs", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  task_type: text("task_type").notNull(),
  provider: text("provider").notNull().default("gemini"),
  model: text("model").notNull().default("gemini-2.5-flash"),
  is_enabled: boolean("is_enabled").notNull().default(true),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

export const aiUsageLogs = pgTable("ai_usage_logs", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  task_type: text("task_type").notNull(),
  input_tokens: integer("input_tokens").default(0),
  output_tokens: integer("output_tokens").default(0),
  cost_estimate: text("cost_estimate"),
  user_id: integer("user_id"),
  ticket_id: integer("ticket_id"),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
