import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { tickets } from "./tickets";
import { users } from "./users";

export const auditLogs = pgTable("audit_logs", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull(),
  ticket_id: integer("ticket_id").references(() => tickets.id),
  user_id: integer("user_id").references(() => users.id),
  action: text("action").notNull(),
  details: text("details"),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
