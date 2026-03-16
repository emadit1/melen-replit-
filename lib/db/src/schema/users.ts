import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { departments } from "./departments";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  full_name: text("full_name").notNull(),
  email: text("email").notNull(),
  password_hash: text("password_hash"),
  google_id: text("google_id"),
  role: text("role").notNull().default("agent"),
  department_id: integer("department_id").references(() => departments.id),
  avatar_url: text("avatar_url"),
  is_active: boolean("is_active").notNull().default(true),
  phone_visible: boolean("phone_visible").notNull().default(true),
  dark_mode: boolean("dark_mode").notNull().default(false),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
