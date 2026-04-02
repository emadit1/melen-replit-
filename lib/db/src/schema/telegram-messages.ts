import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { users } from "./users";
import { tickets } from "./tickets";

export const telegramMessages = pgTable("telegram_messages", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull(),
  tg_message_id: text("tg_message_id"),
  chat_id: text("chat_id").notNull(),
  from_name: text("from_name"),
  body: text("body").notNull(),
  direction: text("direction").notNull().default("in"),
  conv_status: text("conv_status").notNull().default("open"),
  conv_tags: text("conv_tags"),
  assigned_to: integer("assigned_to").references(() => users.id),
  is_note: boolean("is_note").notNull().default(false),
  is_read: boolean("is_read").notNull().default(false),
  ticket_id: integer("ticket_id").references(() => tickets.id),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
