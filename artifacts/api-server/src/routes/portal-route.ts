import { Router } from "express";
import rateLimit from "express-rate-limit";
import { db } from "@workspace/db";
import { tickets, notes, attachments, settings, companies } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";

const portalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { message: "عدد المحاولات تجاوز الحد المسموح، حاول لاحقاً" },
  standardHeaders: true,
  legacyHeaders: false,
});

interface PortalTicketRow {
  id: number;
  ticket_number: number;
  subject: string;
  customer_name: string | null;
  customer_phone: string | null;
  order_number: string | null;
  status: string;
  priority: string;
  channel: string | null;
  category: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  sla_deadline: string | null;
  department_name: string;
}

const router = Router();

router.post("/portal/lookup", portalLimiter, async (req, res) => {
  try {
    const { ticket_number, order_number, phone, company_slug } = req.body;

    if (!phone) {
      return res.status(400).json({ message: "رقم الجوال مطلوب" });
    }

    if (!ticket_number && !order_number) {
      return res.status(400).json({ message: "رقم التذكرة أو رقم الطلب مطلوب" });
    }

    if (!company_slug) {
      return res.status(400).json({ message: "معرّف الشركة مطلوب" });
    }

    const [company] = await db.select().from(companies).where(eq(companies.slug, company_slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    let result;
    if (order_number) {
      result = await db.execute(sql`
        SELECT t.id, t.ticket_number, t.subject, t.customer_name, t.customer_phone,
          t.order_number, t.status, t.priority, t.channel, t.category, t.created_at, t.updated_at,
          t.closed_at, t.sla_deadline,
          COALESCE(d.name, '') as department_name
        FROM tickets t
        LEFT JOIN departments d ON t.department_id = d.id
        WHERE t.company_id = ${company.id}
          AND t.order_number = ${String(order_number)}
          AND t.customer_phone = ${String(phone)}
        ORDER BY t.created_at DESC
        LIMIT 1
      `);
    } else {
      const ticketNum = parseInt(ticket_number);
      if (isNaN(ticketNum)) {
        return res.status(400).json({ message: "رقم التذكرة غير صالح" });
      }
      result = await db.execute(sql`
        SELECT t.id, t.ticket_number, t.subject, t.customer_name, t.customer_phone,
          t.order_number, t.status, t.priority, t.channel, t.category, t.created_at, t.updated_at,
          t.closed_at, t.sla_deadline,
          COALESCE(d.name, '') as department_name
        FROM tickets t
        LEFT JOIN departments d ON t.department_id = d.id
        WHERE t.company_id = ${company.id}
          AND t.ticket_number = ${ticketNum}
          AND t.customer_phone = ${String(phone)}
        ORDER BY t.created_at DESC
        LIMIT 1
      `);
    }

    if (!result.rows || result.rows.length === 0) {
      const msg = order_number
        ? "لم يتم العثور على التذكرة. تأكد من رقم الطلب ورقم الجوال."
        : "لم يتم العثور على التذكرة. تأكد من رقم التذكرة ورقم الجوال.";
      return res.status(404).json({ message: msg });
    }

    const ticket = result.rows[0] as unknown as PortalTicketRow;

    const notesResult = await db.execute(sql`
      SELECT id, author_name, content, type, created_at FROM notes
      WHERE ticket_id = ${ticket.id} AND type = 'public'
      ORDER BY created_at ASC
    `);

    const attachResult = await db.execute(sql`
      SELECT id, file_name, file_url, file_type, created_at FROM attachments
      WHERE ticket_id = ${ticket.id}
      ORDER BY created_at DESC
    `);

    const [companySettings] = await db.select().from(settings)
      .where(eq(settings.company_id, company.id));

    return res.json({
      ticket: {
        ...ticket,
        notes: notesResult.rows || [],
        attachments: attachResult.rows || [],
      },
      branding: {
        name: companySettings?.brand_name || company.name,
        logo: companySettings?.brand_logo || null,
        color: companySettings?.brand_color || company.brand_color || "#E85C36",
      },
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

router.post("/portal/reply", portalLimiter, async (req, res) => {
  try {
    const { ticket_id, ticket_number, phone, content, company_slug } = req.body;

    if (!content || !phone || !company_slug) {
      return res.status(400).json({ message: "المحتوى ورقم الجوال ومعرّف الشركة مطلوبة" });
    }

    const [company] = await db.select().from(companies).where(eq(companies.slug, company_slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    const verifyResult = await db.execute(sql`
      SELECT id, customer_phone FROM tickets
      WHERE company_id = ${company.id} AND id = ${ticket_id} AND customer_phone = ${phone}
    `);
    if (!verifyResult.rows || verifyResult.rows.length === 0) {
      return res.status(403).json({ message: "غير مصرح" });
    }

    const [note] = await db.insert(notes).values({
      company_id: company.id,
      ticket_id: ticket_id,
      author_name: (verifyResult.rows[0] as { customer_phone: string }).customer_phone || "الزبون",
      content: content,
      type: "public",
    }).returning();

    await db.execute(sql`
      UPDATE tickets SET status = CASE WHEN status = 'closed' THEN 'open' ELSE status END,
        updated_at = NOW()
      WHERE id = ${ticket_id}
    `);

    import("./webhook-route").then(m => m.dispatchWebhook(company.id, "message.received", {
      ticket_id, source: "portal", author: phone, content,
    })).catch(() => {});

    return res.status(201).json(note);
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

router.get("/portal/branding/:slug", async (req, res) => {
  try {
    const slug = req.params.slug as string;
    const [company] = await db.select().from(companies).where(eq(companies.slug, slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    const [companySettings] = await db.select().from(settings)
      .where(eq(settings.company_id, company.id));

    return res.json({
      name: companySettings?.brand_name || company.name,
      logo: companySettings?.brand_logo || null,
      color: companySettings?.brand_color || company.brand_color || "#E85C36",
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

router.post("/portal/upload", portalLimiter, async (req, res) => {
  try {
    const { ticket_id, phone, company_slug, file_name, file_url, file_type } = req.body;

    if (!ticket_id || !phone || !company_slug || !file_name || !file_url) {
      return res.status(400).json({ message: "بيانات ناقصة" });
    }

    const [company] = await db.select().from(companies).where(eq(companies.slug, company_slug));
    if (!company) return res.status(404).json({ message: "الشركة غير موجودة" });

    const verify = await db.execute(sql`
      SELECT id FROM tickets
      WHERE id = ${ticket_id} AND company_id = ${company.id} AND customer_phone = ${phone}
    `);
    if (!verify.rows || verify.rows.length === 0) {
      return res.status(403).json({ message: "غير مصرح" });
    }

    const [attachment] = await db.insert(attachments).values({
      company_id: company.id,
      ticket_id: ticket_id,
      file_name: file_name,
      file_url: file_url,
      file_type: file_type || null,
      uploaded_by: null,
    }).returning();

    return res.status(201).json({
      ...attachment,
      uploaded_by_name: phone,
      created_at: attachment.created_at.toISOString(),
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ غير متوقع" });
  }
});

export default router;
