import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { users } from "./users";

export const cannedResponses = pgTable("canned_responses", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull(),
  title: text("title").notNull(),
  content: text("content").notNull(),
  category: text("category"),
  is_shared: boolean("is_shared").notNull().default(true),
  created_by: integer("created_by").references(() => users.id),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
