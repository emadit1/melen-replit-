import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { notes, tickets, notifications, users } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { CreateNoteBody } from "@workspace/api-zod";
import { authMiddleware, authOrApiKey } from "../middleware/auth";

const router: IRouter = Router();

router.get("/tickets/:ticketId/notes", authOrApiKey("notes:read"), async (req, res) => {
  try {
    const ticketId = parseInt(req.params.ticketId as string);
    const companyId = req.user!.company_id;

    const [ticket] = await db.select().from(tickets).where(and(eq(tickets.id, ticketId), eq(tickets.company_id, companyId)));
    if (!ticket) return res.status(404).json({ message: "التذكرة غير موجودة" });

    const noteRows = await db
      .select()
      .from(notes)
      .where(eq(notes.ticket_id, ticketId))
      .orderBy(desc(notes.created_at));

    return res.json(noteRows.map(n => ({
      ...n,
      created_at: n.created_at.toISOString(),
    })));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/tickets/:ticketId/notes", authOrApiKey("notes:write"), async (req, res) => {
  try {
    const ticketId = parseInt(req.params.ticketId as string);
    const companyId = req.user!.company_id;
    const body = CreateNoteBody.parse(req.body);

    const [ticket] = await db.select().from(tickets).where(and(eq(tickets.id, ticketId), eq(tickets.company_id, companyId)));
    if (!ticket) return res.status(404).json({ message: "التذكرة غير موجودة" });

    const [note] = await db.insert(notes).values({
      company_id: companyId,
      ticket_id: ticketId,
      author_id: req.user!.id,
      author_name: req.user!.full_name,
      content: body.content,
      type: body.type,
    }).returning();

    const allCompanyUsers = await db
      .select({ id: users.id, full_name: users.full_name })
      .from(users)
      .where(eq(users.company_id, companyId));

    const sortedUsers = [...allCompanyUsers].sort((a, b) => b.full_name.length - a.full_name.length);
    const mentionedUserIds = new Set<number>();
    let remaining = body.content;
    for (const u of sortedUsers) {
      const mention = `@${u.full_name}`;
      if (remaining.includes(mention)) {
        mentionedUserIds.add(u.id);
        remaining = remaining.split(mention).join('');
      }
    }

    {
      for (const mu of allCompanyUsers.filter(u => mentionedUserIds.has(u.id))) {
        await db.insert(notifications).values({
          company_id: companyId,
          user_id: mu.id,
          type: "mention",
          title: "تم ذكرك في ملاحظة",
          body: `${req.user!.full_name} ذكرك في تذكرة #${ticket.ticket_number}`,
          ticket_id: ticketId,
        });
      }
    }

    const webhookEvent = body.type === "public" ? "message.sent" : "note.created";
    import("./webhook-route").then(m => m.dispatchWebhook(companyId, webhookEvent, {
      ticket_id: ticketId, ticket_number: ticket.ticket_number, note_id: note.id, type: body.type, author: req.user!.full_name,
    })).catch(() => {});

    return res.status(201).json({
      ...note,
      created_at: note.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

export default router;
