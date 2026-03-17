import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { attachments, tickets, users, companies } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { UploadAttachmentBody } from "@workspace/api-zod";
import { authMiddleware } from "../middleware/auth";

const router: IRouter = Router();

router.get("/tickets/:ticketId/attachments", authMiddleware, async (req, res) => {
  try {
    const ticketId = parseInt(req.params.ticketId as string);
    const companyId = req.user!.company_id;

    const [ticket] = await db.select().from(tickets).where(and(eq(tickets.id, ticketId), eq(tickets.company_id, companyId)));
    if (!ticket) return res.status(404).json({ message: "التذكرة غير موجودة" });

    const rows = await db
      .select({
        id: attachments.id,
        ticket_id: attachments.ticket_id,
        file_name: attachments.file_name,
        file_url: attachments.file_url,
        file_type: attachments.file_type,
        uploaded_by: attachments.uploaded_by,
        uploaded_by_name: users.full_name,
        created_at: attachments.created_at,
      })
      .from(attachments)
      .leftJoin(users, eq(attachments.uploaded_by, users.id))
      .where(eq(attachments.ticket_id, ticketId));

    return res.json(rows.map(r => ({
      ...r,
      created_at: r.created_at.toISOString(),
    })));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/tickets/:ticketId/attachments", authMiddleware, async (req, res) => {
  try {
    const ticketId = parseInt(req.params.ticketId as string);
    const companyId = req.user!.company_id;
    const body = UploadAttachmentBody.parse(req.body);

    const [ticket] = await db.select().from(tickets).where(and(eq(tickets.id, ticketId), eq(tickets.company_id, companyId)));
    if (!ticket) return res.status(404).json({ message: "التذكرة غير موجودة" });

    const [attachment] = await db.insert(attachments).values({
      company_id: companyId,
      ticket_id: ticketId,
      file_name: body.file_name,
      file_url: body.file_url,
      file_type: body.file_type || null,
      uploaded_by: req.user!.id,
    }).returning();

    return res.status(201).json({
      ...attachment,
      uploaded_by_name: req.user!.full_name,
      created_at: attachment.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

export default router;
