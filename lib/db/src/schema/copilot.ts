import { pgTable, serial, text, integer, timestamp, boolean } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { users } from "./users";

export const copilotConversations = pgTable("copilot_conversations", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  user_id: integer("user_id").notNull().references(() => users.id),
  title: text("title"),
  is_pinned: boolean("is_pinned").default(false),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

export const copilotMessages = pgTable("copilot_messages", {
  id: serial("id").primaryKey(),
  conversation_id: integer("conversation_id").notNull().references(() => copilotConversations.id),
  role: text("role").notNull(),
  content: text("content").notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
