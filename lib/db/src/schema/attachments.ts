import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { tickets } from "./tickets";
import { users } from "./users";

export const attachments = pgTable("attachments", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull(),
  ticket_id: integer("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  file_name: text("file_name").notNull(),
  file_url: text("file_url").notNull(),
  file_type: text("file_type"),
  uploaded_by: integer("uploaded_by").references(() => users.id),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
