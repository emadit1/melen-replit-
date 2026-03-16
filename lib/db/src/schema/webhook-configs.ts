import { pgTable, serial, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { companies } from "./companies";

export const webhookConfigs = pgTable("webhook_configs", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  url: text("url").notNull(),
  secret: text("secret"),
  events: jsonb("events").default([]).notNull(),
  enabled: boolean("enabled").default(true).notNull(),
  last_triggered_at: timestamp("last_triggered_at"),
  failure_count: integer("failure_count").default(0).notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

export const apiKeys = pgTable("api_keys", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  name: text("name").notNull(),
  key_hash: text("key_hash").notNull(),
  key_prefix: text("key_prefix").notNull(),
  permissions: jsonb("permissions").default([]).notNull(),
  last_used_at: timestamp("last_used_at"),
  expires_at: timestamp("expires_at"),
  enabled: boolean("enabled").default(true).notNull(),
  created_by: integer("created_by"),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
