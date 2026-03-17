import { pgTable, serial, text, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { departments } from "./departments";
import { users } from "./users";

export const tickets = pgTable("tickets", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  ticket_number: integer("ticket_number").notNull(),
  subject: text("subject").notNull().default(""),
  customer_name: text("customer_name").notNull(),
  customer_phone: text("customer_phone"),
  customer_email: text("customer_email"),
  order_number: text("order_number"),
  category: text("category"),
  channel: text("channel").notNull().default("phone"),
  priority: text("priority").notNull().default("normal"),
  status: text("status").notNull().default("open"),
  department_id: integer("department_id").references(() => departments.id),
  assigned_to: integer("assigned_to").references(() => users.id),
  description: text("description"),
  tags: text("tags"),
  sla_deadline: timestamp("sla_deadline"),
  closed_at: timestamp("closed_at"),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("tickets_company_ticket_number_idx").on(table.company_id, table.ticket_number),
]);
