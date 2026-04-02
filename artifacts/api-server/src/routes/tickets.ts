import { Router, type IRouter } from "express";
import { z } from "zod";
import { db } from "@workspace/db";
import { tickets, users, departments, notes, auditLogs, notifications } from "@workspace/db";
import { eq, and, or, like, sql, desc, asc, count, type SQL } from "drizzle-orm";
import { UpdateTicketStatusBody, AssignTicketBody } from "@workspace/api-zod";
import { authMiddleware, authOrApiKey } from "../middleware/auth";
import { routeAIRequest } from "../services/ai-router";
import { getSlaDeadlineForCompany } from "../utils/sla-settings";

interface ClassificationResult {
  department?: string;
  priority?: string;
  category?: string;
  tags?: string[];
  confidence?: string;
}

/** قيم القناة — مصدر واحد داخل هذا الملف لـ POST و PATCH (بدون الاعتماد على حزمة قد تُحمَّل نسخة قديمة منها) */
const ticketChannelZ = z.enum(["whatsapp", "telegram", "email", "phone", "social", "chat"]);

const createTicketBodySchema = z.object({
  subject: z.string(),
  customer_name: z.string(),
  customer_phone: z.string().optional(),
  customer_email: z.string().optional(),
  order_number: z.string().optional(),
  category: z.string().optional(),
  channel: ticketChannelZ,
  priority: z.enum(["low", "normal", "high", "urgent"]),
  status: z.enum(["open", "progress", "waiting", "closed", "resolved"]).optional(),
  department_id: z.number().optional(),
  assigned_to: z.number().optional(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

/** نفس منطق UpdateTicketBody في api-zod لكن مضمّن هنا حتى يُقبل telegram عند تحديث التذكرة */
const updateTicketBodySchema = z.object({
  subject: z.string().optional(),
  customer_name: z.string().optional(),
  customer_phone: z.string().optional(),
  customer_email: z.string().optional(),
  order_number: z.string().optional(),
  category: z.string().optional(),
  channel: ticketChannelZ.optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
  status: z.enum(["open", "progress", "waiting", "closed", "resolved"]).optional(),
  department_id: z.number().nullish(),
  assigned_to: z.number().nullish(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

async function autoProcessTicket(companyId: number, ticketId: number, subject: string, description: string | null, customerName: string, userId: number) {
  await autoClassifyTicket(companyId, ticketId, subject, description, customerName, userId);

  if (description && description.length > 50) {
    try {
      const summaryResponse = await routeAIRequest({
        companyId,
        taskType: "summarize",
        userId,
        ticketId,
        systemPrompt: `أنت "سند". لخص طلب العميل التالي بجملة أو جملتين مختصرتين باللغة العربية.`,
        prompt: `الموضوع: ${subject}\nالوصف: ${description}`,
      });

      if (summaryResponse.text) {
        await db.insert(notes).values({
          company_id: companyId,
          ticket_id: ticketId,
          author_id: userId,
          author_name: "سند (AI)",
          content: `📋 ملخص تلقائي (سند): ${summaryResponse.text}`,
          type: "internal",
        });
      }
    } catch (e) {
      console.error("Auto-summarize failed (non-blocking):", e instanceof Error ? e.message : "unknown error");
    }
  }
}

async function autoClassifyTicket(companyId: number, ticketId: number, subject: string, description: string | null, customerName: string, userId: number) {
  try {
    const response = await routeAIRequest({
      companyId,
      taskType: "classify",
      userId,
      ticketId,
      jsonMode: true,
      systemPrompt: `أنت "سند"، مساعد ذكي لتصنيف تذاكر الدعم الفني. صنف التذكرة التالية.
أجب بصيغة JSON فقط بالشكل التالي:
{
  "department": "الدعم الفني" أو "المبيعات" أو "الشحن والتوصيل",
  "priority": "low" أو "normal" أو "high" أو "urgent",
  "category": "فئة المشكلة",
  "tags": ["وسم1", "وسم2"],
  "confidence": "high" أو "medium" أو "low"
}`,
      prompt: `الموضوع: ${subject || "بدون موضوع"}\nالوصف: ${description || "بدون وصف"}\nاسم العميل: ${customerName || "غير محدد"}`,
    });

    const classification: ClassificationResult = JSON.parse(response.text);

    if (classification.confidence === "high" || classification.confidence === "medium") {
      const updateData: Record<string, unknown> = {};

      if (classification.category) {
        updateData.category = classification.category;
      }
      if (classification.tags && Array.isArray(classification.tags)) {
        updateData.tags = JSON.stringify(classification.tags);
      }
      if (classification.priority && ["low", "normal", "high", "urgent"].includes(classification.priority)) {
        updateData.priority = classification.priority;
      }

      if (classification.department) {
        const [dept] = await db.select({ id: departments.id })
          .from(departments)
          .where(and(eq(departments.company_id, companyId), eq(departments.name, classification.department)));
        if (dept) {
          updateData.department_id = dept.id;
        }
      }

      if (Object.keys(updateData).length > 0) {
        await db.update(tickets).set(updateData).where(eq(tickets.id, ticketId));
      }
    }
  } catch (e) {
    console.error("Auto-classification failed (non-blocking):", e instanceof Error ? e.message : "unknown error");
  }
}

const router: IRouter = Router();

router.get("/tickets", authOrApiKey("tickets:read"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { status, priority, department_id, assigned_to, search, page = "1", limit = "20" } = req.query;
    const pageNum = parseInt(page as string) || 1;
    const limitNum = parseInt(limit as string) || 20;
    const offset = (pageNum - 1) * limitNum;

    const conditions: (SQL | undefined)[] = [eq(tickets.company_id, companyId)];

    if (status && status !== "all") conditions.push(eq(tickets.status, status as string));
    if (priority) conditions.push(eq(tickets.priority, priority as string));
    if (department_id) conditions.push(eq(tickets.department_id, parseInt(department_id as string)));
    if (assigned_to) conditions.push(eq(tickets.assigned_to, parseInt(assigned_to as string)));
    if (search) {
      conditions.push(
        or(
          like(tickets.customer_name, `%${search}%`),
          like(tickets.subject, `%${search}%`),
          sql`CAST(${tickets.ticket_number} AS TEXT) = ${search as string}`
        )
      );
    }
    if (req.user!.role === "agent") {
      conditions.push(eq(tickets.assigned_to, req.user!.id));
    }

    const where = and(...conditions);

    const ticketRows = await db
      .select({
        id: tickets.id,
        ticket_number: tickets.ticket_number,
        subject: tickets.subject,
        customer_name: tickets.customer_name,
        customer_phone: tickets.customer_phone,
        customer_email: tickets.customer_email,
        order_number: tickets.order_number,
        category: tickets.category,
        channel: tickets.channel,
        priority: tickets.priority,
        status: tickets.status,
        department_id: tickets.department_id,
        department_name: departments.name,
        assigned_to: tickets.assigned_to,
        assigned_to_name: users.full_name,
        description: tickets.description,
        tags: tickets.tags,
        sla_deadline: tickets.sla_deadline,
        closed_at: tickets.closed_at,
        created_at: tickets.created_at,
        updated_at: tickets.updated_at,
      })
      .from(tickets)
      .leftJoin(departments, eq(tickets.department_id, departments.id))
      .leftJoin(users, eq(tickets.assigned_to, users.id))
      .where(where)
      .orderBy(desc(tickets.created_at))
      .limit(limitNum)
      .offset(offset);

    const [totalResult] = await db.select({ count: count() }).from(tickets).where(where);

    const ticketList = ticketRows.map(t => {
      let sla_status = null;
      if (t.sla_deadline && t.status !== "closed" && t.status !== "resolved") {
        const now = new Date();
        const deadline = new Date(t.sla_deadline);
        const diff = deadline.getTime() - now.getTime();
        if (diff < 0) sla_status = "overdue";
        else if (diff < 3600000) sla_status = "warning";
        else sla_status = "ok";
      }
      return {
        ...t,
        tags: t.tags ? JSON.parse(t.tags) : null,
        sla_deadline: t.sla_deadline?.toISOString() || null,
        closed_at: t.closed_at?.toISOString() || null,
        created_at: t.created_at.toISOString(),
        updated_at: t.updated_at.toISOString(),
        sla_status,
      };
    });

    return res.json({
      tickets: ticketList,
      total: totalResult.count,
      page: pageNum,
      limit: limitNum,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/tickets", authOrApiKey("tickets:write"), async (req, res) => {
  try {
    const body = createTicketBodySchema.parse(req.body);
    const companyId = req.user!.company_id;

    const [maxTicket] = await db
      .select({ max: sql<number>`COALESCE(MAX(ticket_number), 0)` })
      .from(tickets)
      .where(eq(tickets.company_id, companyId));

    const ticketNumber = (maxTicket?.max || 0) + 1;

    const slaDeadline = await getSlaDeadlineForCompany(companyId);

    const [ticket] = await db.insert(tickets).values({
      company_id: companyId,
      ticket_number: ticketNumber,
      subject: body.subject,
      customer_name: body.customer_name,
      customer_phone: body.customer_phone || null,
      customer_email: body.customer_email || null,
      order_number: body.order_number || null,
      category: body.category || null,
      channel: body.channel,
      priority: body.priority,
      status: body.status || "open",
      department_id: body.department_id || null,
      assigned_to: body.assigned_to || null,
      description: body.description || null,
      tags: body.tags ? JSON.stringify(body.tags) : null,
      sla_deadline: slaDeadline,
    }).returning();

    await db.insert(auditLogs).values({
      company_id: companyId,
      ticket_id: ticket.id,
      user_id: req.user!.id,
      action: "ticket_created",
      details: `تذكرة #${ticketNumber} - ${body.customer_name}`,
    });

    autoProcessTicket(companyId, ticket.id, body.subject, body.description || null, body.customer_name, req.user!.id);

    if (body.assigned_to && body.assigned_to !== req.user!.id) {
      db.insert(notifications).values({
        company_id: companyId,
        user_id: body.assigned_to,
        type: "assignment",
        title: "تذكرة جديدة مُعيّنة لك",
        body: `تذكرة جديدة #${ticketNumber}: ${body.subject}`,
        ticket_id: ticket.id,
      }).catch(() => {});
    }

    import("./webhook-route").then(m => m.dispatchWebhook(companyId, "ticket.created", {
      ticket_id: ticket.id, ticket_number: ticketNumber, subject: body.subject,
      customer_name: body.customer_name, status: body.status || "open", priority: body.priority,
    })).catch(() => {});

    return res.status(201).json({
      ...ticket,
      tags: ticket.tags ? JSON.parse(ticket.tags) : null,
      sla_deadline: ticket.sla_deadline?.toISOString() || null,
      closed_at: ticket.closed_at?.toISOString() || null,
      created_at: ticket.created_at.toISOString(),
      updated_at: ticket.updated_at.toISOString(),
    });
  } catch (e: unknown) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ message: "خطأ في البيانات", issues: e.issues });
    }
    return res.status(400).json({ message: e instanceof Error ? e.message : String(e) });
  }
});

router.get("/tickets/:id", authOrApiKey("tickets:read"), async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;

    const [ticket] = await db
      .select({
        id: tickets.id,
        ticket_number: tickets.ticket_number,
        subject: tickets.subject,
        customer_name: tickets.customer_name,
        customer_phone: tickets.customer_phone,
        customer_email: tickets.customer_email,
        order_number: tickets.order_number,
        category: tickets.category,
        channel: tickets.channel,
        priority: tickets.priority,
        status: tickets.status,
        department_id: tickets.department_id,
        department_name: departments.name,
        assigned_to: tickets.assigned_to,
        assigned_to_name: users.full_name,
        description: tickets.description,
        tags: tickets.tags,
        sla_deadline: tickets.sla_deadline,
        closed_at: tickets.closed_at,
        created_at: tickets.created_at,
        updated_at: tickets.updated_at,
      })
      .from(tickets)
      .leftJoin(departments, eq(tickets.department_id, departments.id))
      .leftJoin(users, eq(tickets.assigned_to, users.id))
      .where(and(eq(tickets.id, id), eq(tickets.company_id, companyId)));

    if (!ticket) return res.status(404).json({ message: "التذكرة غير موجودة" });

    const notesCount = await db.select({ count: count() }).from(notes).where(eq(notes.ticket_id, id));

    const [creatorRow] = await db
      .select({ full_name: users.full_name })
      .from(auditLogs)
      .innerJoin(users, eq(auditLogs.user_id, users.id))
      .where(
        and(
          eq(auditLogs.ticket_id, id),
          eq(auditLogs.company_id, companyId),
          eq(auditLogs.action, "ticket_created"),
        ),
      )
      .orderBy(asc(auditLogs.created_at))
      .limit(1);

    return res.json({
      ...ticket,
      tags: ticket.tags ? JSON.parse(ticket.tags) : null,
      sla_deadline: ticket.sla_deadline?.toISOString() || null,
      closed_at: ticket.closed_at?.toISOString() || null,
      created_at: ticket.created_at.toISOString(),
      updated_at: ticket.updated_at.toISOString(),
      notes_count: notesCount[0]?.count || 0,
      created_by_name: creatorRow?.full_name ?? null,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/tickets/:id", authOrApiKey("tickets:write"), async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;
    const body = updateTicketBodySchema.parse(req.body);

    const updateData: Partial<typeof tickets.$inferInsert> = { updated_at: new Date() };
    if (body.subject !== undefined) updateData.subject = body.subject;
    if (body.customer_name !== undefined) updateData.customer_name = body.customer_name;
    if (body.customer_phone !== undefined) updateData.customer_phone = body.customer_phone;
    if (body.customer_email !== undefined) updateData.customer_email = body.customer_email;
    if (body.order_number !== undefined) updateData.order_number = body.order_number;
    if (body.category !== undefined) updateData.category = body.category;
    if (body.channel !== undefined) updateData.channel = body.channel;
    if (body.priority !== undefined) updateData.priority = body.priority;
    if (body.status !== undefined) {
      updateData.status = body.status;
      if (body.status === "closed" || body.status === "resolved") {
        updateData.closed_at = new Date();
      }
    }
    if (body.department_id !== undefined) updateData.department_id = body.department_id;
    if (body.assigned_to !== undefined) updateData.assigned_to = body.assigned_to;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.tags !== undefined) updateData.tags = JSON.stringify(body.tags);

    const [updated] = await db
      .update(tickets)
      .set(updateData)
      .where(and(eq(tickets.id, id), eq(tickets.company_id, companyId)))
      .returning();

    if (!updated) return res.status(404).json({ message: "التذكرة غير موجودة" });

    await db.insert(auditLogs).values({
      company_id: companyId,
      ticket_id: id,
      user_id: req.user!.id,
      action: "ticket_updated",
      details: JSON.stringify(body),
    });

    const webhookEvent = (body.status === "closed" || body.status === "resolved") ? "ticket.closed" : "ticket.updated";
    import("./webhook-route").then(m => m.dispatchWebhook(companyId, webhookEvent, {
      ticket_id: id, ticket_number: updated.ticket_number, changes: body,
    })).catch(() => {});

    return res.json({
      ...updated,
      tags: updated.tags ? JSON.parse(updated.tags) : null,
      sla_deadline: updated.sla_deadline?.toISOString() || null,
      closed_at: updated.closed_at?.toISOString() || null,
      created_at: updated.created_at.toISOString(),
      updated_at: updated.updated_at.toISOString(),
    });
  } catch (e: unknown) {
    if (e instanceof z.ZodError) {
      return res.status(400).json({ message: "خطأ في البيانات", issues: e.issues });
    }
    return res.status(400).json({ message: e instanceof Error ? e.message : String(e) });
  }
});

router.delete("/tickets/:id", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;

    const [deleted] = await db
      .delete(tickets)
      .where(and(eq(tickets.id, id), eq(tickets.company_id, companyId)))
      .returning();

    if (!deleted) return res.status(404).json({ message: "التذكرة غير موجودة" });

    await db.insert(auditLogs).values({
      company_id: companyId,
      ticket_id: id,
      user_id: req.user!.id,
      action: "ticket_deleted",
      details: `حذف تذكرة #${deleted.ticket_number}`,
    });

    return res.json({ message: "تم حذف التذكرة" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/tickets/:id/status", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;
    const { status } = UpdateTicketStatusBody.parse(req.body);

    const updateData: Partial<typeof tickets.$inferInsert> = { status, updated_at: new Date() };
    if (status === "closed" || status === "resolved") {
      updateData.closed_at = new Date();
    }

    const [updated] = await db
      .update(tickets)
      .set(updateData)
      .where(and(eq(tickets.id, id), eq(tickets.company_id, companyId)))
      .returning();

    if (!updated) return res.status(404).json({ message: "التذكرة غير موجودة" });

    await db.insert(auditLogs).values({
      company_id: companyId,
      ticket_id: id,
      user_id: req.user!.id,
      action: "status_changed",
      details: `تم تغيير الحالة إلى ${status}`,
    });

    if (updated.assigned_to && updated.assigned_to !== req.user!.id) {
      const statusLabels: Record<string, string> = { open: "مفتوحة", progress: "قيد المعالجة", waiting: "بانتظار العميل", closed: "مغلقة", resolved: "محلولة" };
      db.insert(notifications).values({
        company_id: companyId,
        user_id: updated.assigned_to,
        type: "status_change",
        title: "تغيير حالة تذكرة",
        body: `التذكرة #${updated.ticket_number} أصبحت: ${statusLabels[status] || status}`,
        ticket_id: id,
      }).catch(() => {});
    }

    const statusEvent = (status === "closed" || status === "resolved") ? "ticket.closed" : "ticket.updated";
    import("./webhook-route").then(m => m.dispatchWebhook(companyId, statusEvent, {
      ticket_id: id, ticket_number: updated.ticket_number, status,
    })).catch(() => {});

    return res.json({
      ...updated,
      tags: updated.tags ? JSON.parse(updated.tags) : null,
      sla_deadline: updated.sla_deadline?.toISOString() || null,
      closed_at: updated.closed_at?.toISOString() || null,
      created_at: updated.created_at.toISOString(),
      updated_at: updated.updated_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.patch("/tickets/:id/assign", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;
    const { assigned_to } = AssignTicketBody.parse(req.body);

    const [updated] = await db
      .update(tickets)
      .set({ assigned_to, updated_at: new Date() })
      .where(and(eq(tickets.id, id), eq(tickets.company_id, companyId)))
      .returning();

    if (!updated) return res.status(404).json({ message: "التذكرة غير موجودة" });

    await db.insert(auditLogs).values({
      company_id: companyId,
      ticket_id: id,
      user_id: req.user!.id,
      action: "ticket_assigned",
      details: `تم تعيين التذكرة`,
    });

    if (assigned_to && assigned_to !== req.user!.id) {
      db.insert(notifications).values({
        company_id: companyId,
        user_id: assigned_to,
        type: "assignment",
        title: "تذكرة جديدة مُعيّنة لك",
        body: `تم تعيين التذكرة #${updated.ticket_number} لك`,
        ticket_id: id,
      }).catch(() => {});
    }

    import("./webhook-route").then(m => m.dispatchWebhook(companyId, "ticket.assigned", {
      ticket_id: id, ticket_number: updated.ticket_number, assigned_to,
    })).catch(() => {});

    return res.json({
      ...updated,
      tags: updated.tags ? JSON.parse(updated.tags) : null,
      sla_deadline: updated.sla_deadline?.toISOString() || null,
      closed_at: updated.closed_at?.toISOString() || null,
      created_at: updated.created_at.toISOString(),
      updated_at: updated.updated_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

export default router;
