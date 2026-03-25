import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { settings, tickets, notes } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";
import nodemailer from "nodemailer";

const router: IRouter = Router();

router.get("/email/settings", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
    if (!row) return res.json({ configured: false });

    return res.json({
      configured: !!row.email_imap_host,
      enabled: row.email_enabled,
      imap_host: row.email_imap_host || "",
      imap_port: row.email_imap_port || 993,
      imap_user: row.email_imap_user || "",
      imap_tls: row.email_imap_tls !== false,
      smtp_host: row.email_smtp_host || "",
      smtp_port: row.email_smtp_port || 587,
      smtp_user: row.email_smtp_user || "",
      has_imap_password: !!row.email_imap_password,
      has_smtp_password: !!row.email_smtp_password,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/email/settings", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = req.body ?? {};

    const updateData: Record<string, unknown> = { updated_at: new Date() };

    if (body.imap_host !== undefined) updateData.email_imap_host = body.imap_host;
    if (body.imap_port !== undefined) updateData.email_imap_port = body.imap_port;
    if (body.imap_user !== undefined) updateData.email_imap_user = body.imap_user;
    if (body.imap_password !== undefined) updateData.email_imap_password = body.imap_password;
    if (body.imap_tls !== undefined) updateData.email_imap_tls = body.imap_tls;
    if (body.smtp_host !== undefined) updateData.email_smtp_host = body.smtp_host;
    if (body.smtp_port !== undefined) updateData.email_smtp_port = body.smtp_port;
    if (body.smtp_user !== undefined) updateData.email_smtp_user = body.smtp_user;
    if (body.smtp_password !== undefined) updateData.email_smtp_password = body.smtp_password;
    if (body.enabled !== undefined) updateData.email_enabled = body.enabled;

    const [existing] = await db
      .select({ id: settings.id })
      .from(settings)
      .where(eq(settings.company_id, companyId));

    if (!existing) {
      await db.insert(settings).values({
        company_id: companyId,
        ...updateData,
      });
    } else {
      await db
        .update(settings)
        .set(updateData)
        .where(eq(settings.company_id, companyId));
    }

    return res.json({ message: "تم حفظ إعدادات البريد الإلكتروني" });
  } catch (e: any) {
    console.error("[email/settings PATCH]", e);
    return res.status(500).json({ message: e.message });
  }
});

router.post("/email/test", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));

    if (!row?.email_smtp_host || !row?.email_smtp_user || !row?.email_smtp_password) {
      return res.status(400).json({ message: "إعدادات SMTP غير مكتملة" });
    }

    const transporter = nodemailer.createTransport({
      host: row.email_smtp_host,
      port: row.email_smtp_port || 587,
      secure: (row.email_smtp_port || 587) === 465,
      auth: {
        user: row.email_smtp_user,
        pass: row.email_smtp_password,
      },
    });

    await transporter.verify();

    return res.json({ message: "تم التحقق من اتصال SMTP بنجاح" });
  } catch (e: any) {
    return res.status(500).json({ message: `فشل الاتصال: ${e.message}` });
  }
});

router.post("/email/send", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { to, subject, body, ticket_id } = req.body;

    if (!to || !subject || !body) {
      return res.status(400).json({ message: "المستلم والموضوع والمحتوى مطلوبون" });
    }

    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));

    if (!row?.email_smtp_host || !row?.email_smtp_user || !row?.email_smtp_password) {
      return res.status(400).json({ message: "إعدادات SMTP غير مُعدة" });
    }

    const transporter = nodemailer.createTransport({
      host: row.email_smtp_host,
      port: row.email_smtp_port || 587,
      secure: (row.email_smtp_port || 587) === 465,
      auth: {
        user: row.email_smtp_user,
        pass: row.email_smtp_password,
      },
    });

    await transporter.sendMail({
      from: row.email_smtp_user,
      to,
      subject,
      html: body,
    });

    if (ticket_id) {
      const [ticket] = await db.select().from(tickets)
        .where(eq(tickets.id, ticket_id));
      if (!ticket || ticket.company_id !== companyId) {
        return res.status(403).json({ message: "التذكرة غير موجودة أو لا تنتمي لشركتك" });
      }
      await db.insert(notes).values({
        company_id: companyId,
        ticket_id,
        author_id: req.user!.id,
        author_name: req.user!.full_name || "الوكيل",
        content: `تم إرسال بريد إلكتروني إلى ${to}\nالموضوع: ${subject}\n\n${body}`,
        type: "internal",
      });
    }

    return res.json({ message: "تم إرسال البريد الإلكتروني بنجاح" });
  } catch (e: any) {
    return res.status(500).json({ message: `فشل الإرسال: ${e.message}` });
  }
});

export default router;
