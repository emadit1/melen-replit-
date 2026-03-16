import { pgTable, serial, integer, varchar, jsonb, timestamp, boolean } from "drizzle-orm/pg-core";
import { users } from "./users";
import { companies } from "./companies";

export const scheduledReports = pgTable("scheduled_reports", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  created_by: integer("created_by").notNull().references(() => users.id),
  name: varchar("name", { length: 255 }).notNull(),
  report_type: varchar("report_type", { length: 50 }).notNull(),
  format: varchar("format", { length: 10 }).notNull().default("csv"),
  schedule: varchar("schedule", { length: 20 }).notNull(),
  recipients: jsonb("recipients").notNull().default('[]'),
  filters: jsonb("filters").notNull().default('{}'),
  enabled: boolean("enabled").notNull().default(true),
  last_sent_at: timestamp("last_sent_at"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});
