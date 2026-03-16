import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { companies } from "./companies";

export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id).unique(),
  brand_name: text("brand_name"),
  brand_logo: text("brand_logo"),
  brand_color: text("brand_color"),
  sla_default_hours: integer("sla_default_hours").default(24),
  business_hours_start: text("business_hours_start").default("09:00"),
  business_hours_end: text("business_hours_end").default("17:00"),
  business_days: text("business_days").default("[0,1,2,3,4]"),
  session_timeout_agent: integer("session_timeout_agent").default(480),
  session_timeout_supervisor: integer("session_timeout_supervisor").default(240),
  wa_phone_number_id: text("wa_phone_number_id"),
  wa_verify_token: text("wa_verify_token"),
  wa_access_token: text("wa_access_token"),
  wa_test_phone: text("wa_test_phone"),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});
