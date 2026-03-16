import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { users } from "./users";
import { tickets } from "./tickets";

export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull(),
  user_id: integer("user_id").notNull().references(() => users.id),
  type: text("type").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  ticket_id: integer("ticket_id").references(() => tickets.id),
  read: boolean("read").notNull().default(false),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
