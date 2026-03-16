import { pgTable, serial, integer, varchar, text, timestamp } from "drizzle-orm/pg-core";
import { tickets } from "./tickets";
import { companies } from "./companies";

export const ticketRatings = pgTable("ticket_ratings", {
  id: serial("id").primaryKey(),
  company_id: integer("company_id").notNull().references(() => companies.id),
  ticket_id: integer("ticket_id").notNull().references(() => tickets.id),
  rating: integer("rating").notNull(),
  comment: text("comment"),
  rated_by_name: varchar("rated_by_name", { length: 255 }),
  rated_by_email: varchar("rated_by_email", { length: 255 }),
  created_at: timestamp("created_at").defaultNow().notNull(),
});
