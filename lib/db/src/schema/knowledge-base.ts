import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";
import { companies } from "./companies";
import { users } from "./users";

export const knowledgeBaseArticles = pgTable("knowledge_base_articles", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  title: text("title").notNull(),
  content: text("content").notNull(),
  category: text("category"),
  is_published: boolean("is_published").notNull().default(true),
  created_by: integer("created_by").references(() => users.id),
  created_at: timestamp("created_at").defaultNow().notNull(),
  updated_at: timestamp("updated_at").defaultNow().notNull(),
});

export const knowledgeBaseFiles = pgTable("knowledge_base_files", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  file_name: text("file_name").notNull(),
  file_type: text("file_type").notNull(),
  content_text: text("content_text"),
  uploaded_by: integer("uploaded_by").references(() => users.id),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
