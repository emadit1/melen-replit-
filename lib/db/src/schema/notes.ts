import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { tickets } from "./tickets";
import { users } from "./users";

export const notes = pgTable("notes", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull(),
  ticket_id: integer("ticket_id").notNull().references(() => tickets.id, { onDelete: "cascade" }),
  author_id: integer("author_id").references(() => users.id),
  author_name: text("author_name"),
  content: text("content").notNull(),
  type: text("type").notNull().default("internal"),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
