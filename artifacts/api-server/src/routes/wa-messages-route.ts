import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { waMessages, users, settings } from "@workspace/db";
import { eq, and, desc, sql } from "drizzle-orm";
import { SendWaMessageBody } from "@workspace/api-zod";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

router.get("/wa/messages", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { conv_status, assigned_to } = req.query;

    const conversations = await db.execute(sql`
      SELECT DISTINCT ON (from_number)
        from_number as phone,
        COALESCE(
          from_name,
          (SELECT w3.from_name FROM wa_messages w3
           WHERE w3.from_number = wa_messages.from_number
             AND w3.company_id = ${companyId}
             AND w3.from_name IS NOT NULL
           ORDER BY w3.created_at DESC LIMIT 1)
        ) as name,
        body as last_message,
        created_at as last_message_time,
        conv_status,
        assigned_to,
        ticket_id,
        (SELECT COUNT(*) FROM wa_messages w2 WHERE w2.from_number = wa_messages.from_number AND w2.is_read = false AND w2.company_id = ${companyId})::int as unread_count,
        (SELECT full_name FROM users WHERE users.id = wa_messages.assigned_to) as assigned_to_name
      FROM wa_messages
      WHERE company_id = ${companyId}
        ${conv_status ? sql`AND conv_status = ${conv_status as string}` : sql``}
        ${assigned_to ? sql`AND assigned_to = ${parseInt(assigned_to as string)}` : sql``}
      ORDER BY from_number, created_at DESC
    `);

    return res.json(conversations.rows || []);
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/wa/messages/:phone", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const phone = req.params.phone as string;

    const messages = await db
      .select({
        id: waMessages.id,
        wa_id: waMessages.wa_id,
        from_number: waMessages.from_number,
        from_name: waMessages.from_name,
        body: waMessages.body,
        direction: waMessages.direction,
        conv_status: waMessages.conv_status,
        conv_tags: waMessages.conv_tags,
        assigned_to: waMessages.assigned_to,
        assigned_to_name: users.full_name,
        is_note: waMessages.is_note,
        is_read: waMessages.is_read,
        ticket_id: waMessages.ticket_id,
        created_at: waMessages.created_at,
      })
      .from(waMessages)
      .leftJoin(users, eq(waMessages.assigned_to, users.id))
      .where(and(eq(waMessages.from_number, phone), eq(waMessages.company_id, companyId)))
      .orderBy(waMessages.created_at);

    await db
      .update(waMessages)
      .set({ is_read: true })
      .where(and(eq(waMessages.from_number, phone), eq(waMessages.company_id, companyId)));

    return res.json(messages.map(m => ({
      ...m,
      created_at: m.created_at.toISOString(),
    })));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/wa/send", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = SendWaMessageBody.parse(req.body);

    const [settingsRow] = await db.select().from(settings).where(eq(settings.company_id, companyId));
    const waToken = settingsRow?.wa_access_token || process.env.WA_TOKEN;
    const phoneNumberId = settingsRow?.wa_phone_number_id || process.env.WA_PHONE_NUMBER_ID;

    if (waToken && phoneNumberId) {
      try {
        const waRes = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${waToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: body.phone.replace(/\D/g, ""),
            type: "text",
            text: { body: body.message },
          }),
        });
        if (!waRes.ok) {
          const waData = await waRes.json().catch(() => ({}));
          console.error("[wa/send] Graph API error:", waRes.status, waData);
        }
      } catch (e) {
        console.error("[wa/send] fetch failed:", e);
      }
    }

    const [msg] = await db.insert(waMessages).values({
      company_id: companyId,
      from_number: body.phone,
      body: body.message,
      direction: "out",
      is_read: true,
    }).returning();

    return res.json({
      ...msg,
      created_at: msg.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.patch("/wa/conversations/:phone/status", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const phone = req.params.phone as string;
    const { status } = req.body;

    await db
      .update(waMessages)
      .set({ conv_status: status })
      .where(and(eq(waMessages.from_number, phone), eq(waMessages.company_id, companyId)));

    return res.json({ message: "تم تحديث حالة المحادثة" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/wa/conversations/:phone/assign", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const phone = req.params.phone as string;
    const { assigned_to } = req.body;

    await db
      .update(waMessages)
      .set({ assigned_to })
      .where(and(eq(waMessages.from_number, phone), eq(waMessages.company_id, companyId)));

    return res.json({ message: "تم تعيين المحادثة" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/wa/send-test", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const [settingsRow] = await db
      .select({
        wa_access_token: settings.wa_access_token,
        wa_phone_number_id: settings.wa_phone_number_id,
        wa_test_phone: settings.wa_test_phone,
      })
      .from(settings)
      .where(eq(settings.company_id, companyId));

    const body = req.body != null && typeof req.body === "object" ? (req.body as Record<string, unknown>) : {};
    const toFromRequest =
      typeof body.to === "string"
        ? body.to.trim()
        : typeof body.wa_test_phone === "string"
          ? body.wa_test_phone.trim()
          : "";

    const phoneNumberIdFromBody =
      typeof body.phone_number_id === "string"
        ? body.phone_number_id.trim()
        : typeof body.wa_phone_number_id === "string"
          ? body.wa_phone_number_id.trim()
          : "";
    const accessTokenFromBody = typeof body.access_token === "string" ? body.access_token.trim() : "";
    const messageFromBody =
      typeof body.message === "string"
        ? body.message.trim().slice(0, 4096)
        : typeof body.text === "string"
          ? body.text.trim().slice(0, 4096)
          : "";
    const previewText = messageFromBody || "أهلاً بيك 👋 — رسالة تجريبية من نظام ميلن.";

    const waToken = accessTokenFromBody || settingsRow?.wa_access_token || process.env.WA_TOKEN;
    const phoneNumberId = phoneNumberIdFromBody || settingsRow?.wa_phone_number_id || process.env.WA_PHONE_NUMBER_ID;
    const testPhone = (toFromRequest || settingsRow?.wa_test_phone || "").trim();

    if (!testPhone) {
      return res.status(400).json({
        message: "أدخل «رقم الاختبار (المستلم)» في تبويب واتساب ثم جرّب الإرسال أو احفظ الإعدادات.",
      });
    }
    if (!waToken || !phoneNumberId) {
      return res.status(400).json({ message: "إعدادات واتساب غير مكتملة (Phone Number ID أو Access Token)" });
    }

    const waRes = await fetch(`https://graph.facebook.com/v20.0/${phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${waToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: testPhone.replace(/\D/g, ""),
        type: "text",
        text: { body: previewText },
      }),
    });
    const waData = await waRes.json();

    if (!waRes.ok) {
      return res.status(400).json({ message: "فشل إرسال الرسالة التجريبية", details: waData });
    }

    return res.json({ message: "تم إرسال الرسالة التجريبية بنجاح", data: waData });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/wa/webhook", async (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (!token || !mode) {
    return res.sendStatus(403);
  }

  const [matchedSettings] = await db
    .select({ company_id: settings.company_id })
    .from(settings)
    .where(eq(settings.wa_verify_token, token as string));

  if (!matchedSettings) {
    const verifyToken = process.env.WA_VERIFY_TOKEN;
    if (verifyToken && mode === "subscribe" && token === verifyToken) {
      return res.status(200).send(challenge);
    }
    return res.sendStatus(403);
  }

  if (mode === "subscribe") {
    return res.status(200).send(challenge);
  }
  return res.sendStatus(403);
});

router.post("/wa/webhook", async (req, res) => {
  try {
    const body = req.body;
    if (body.object === "whatsapp_business_account") {
      for (const entry of body.entry || []) {
        const phoneNumberId = entry.id;

        let companyId: number | null = null;
        if (phoneNumberId) {
          const [match] = await db
            .select({ company_id: settings.company_id })
            .from(settings)
            .where(eq(settings.wa_phone_number_id, String(phoneNumberId)));
          companyId = match?.company_id ?? null;
        }

        if (!companyId) {
          console.warn(`WhatsApp webhook: no company found for phone_number_id=${phoneNumberId}`);
          continue;
        }

        for (const change of entry.changes || []) {
          if (change.field === "messages") {
            for (const msg of change.value?.messages || []) {
              const from = msg.from;
              const text = msg.text?.body || "";
              const contactName = change.value?.contacts?.[0]?.profile?.name || "";

              await db.insert(waMessages).values({
                company_id: companyId,
                wa_id: msg.id,
                from_number: from,
                from_name: contactName,
                body: text,
                direction: "in",
              });
            }
          }
        }
      }
    }
    return res.json({ message: "ok" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/wa/simulate-incoming", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = req.body ?? {};
    const phone = (body.phone as string)?.trim() || `9665${Math.floor(10000000 + Math.random() * 90000000)}`;
    const name = (body.name as string)?.trim() || "عميل تجريبي";
    const message = (body.message as string)?.trim() || "السلام عليكم، عندي استفسار بخصوص طلبي";

    const [msg] = await db.insert(waMessages).values({
      company_id: companyId,
      from_number: phone,
      from_name: name,
      body: message,
      direction: "in",
      conv_status: "open",
      is_read: false,
    }).returning();

    return res.json({
      ...msg,
      created_at: msg.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
