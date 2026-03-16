import { pgTable, serial, integer, jsonb, timestamp } from "drizzle-orm/pg-core";
import { users } from "./users";
import { companies } from "./companies";

export const dashboardConfigs = pgTable("dashboard_configs", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  user_id: integer("user_id").notNull().references(() => users.id),
  widgets: jsonb("widgets").notNull().default('[]'),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});
