import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { copilotConversations, copilotMessages, tickets, settings } from "@workspace/db";
import { eq, and, desc, count, sql } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";
import { streamAIRequest } from "../services/ai-router";

const router: IRouter = Router();

async function verifyConversationOwnership(convId: number, userId: number, companyId: number) {
  const [conv] = await db
    .select()
    .from(copilotConversations)
    .where(and(
      eq(copilotConversations.id, convId),
      eq(copilotConversations.user_id, userId),
      eq(copilotConversations.company_id, companyId),
    ));
  return conv;
}

router.get("/copilot/conversations", authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const convs = await db
      .select()
      .from(copilotConversations)
      .where(eq(copilotConversations.user_id, userId))
      .orderBy(desc(copilotConversations.is_pinned), desc(copilotConversations.updated_at));

    return res.json(convs.map((c) => ({
      ...c,
      created_at: c.created_at.toISOString(),
      updated_at: c.updated_at.toISOString(),
    })));
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في جلب المحادثات" });
  }
});

router.post("/copilot/conversations", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const userId = req.user!.id;

    const [conv] = await db.insert(copilotConversations).values({
      company_id: companyId,
      user_id: userId,
      title: "محادثة جديدة",
    }).returning();

    return res.status(201).json({
      ...conv,
      created_at: conv.created_at.toISOString(),
      updated_at: conv.updated_at.toISOString(),
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في إنشاء المحادثة" });
  }
});

router.get("/copilot/conversations/:id/messages", authMiddleware, async (req, res) => {
  try {
    const convId = parseInt(req.params.id as string);
    if (!Number.isFinite(convId)) return res.status(400).json({ message: "معرف محادثة غير صالح" });

    const conv = await verifyConversationOwnership(convId, req.user!.id, req.user!.company_id);
    if (!conv) return res.status(404).json({ message: "المحادثة غير موجودة" });

    const msgs = await db
      .select()
      .from(copilotMessages)
      .where(eq(copilotMessages.conversation_id, convId))
      .orderBy(copilotMessages.created_at);

    return res.json(msgs.map((m) => ({
      ...m,
      created_at: m.created_at.toISOString(),
    })));
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في جلب الرسائل" });
  }
});

router.delete("/copilot/conversations/:id", authMiddleware, async (req, res) => {
  try {
    const convId = parseInt(req.params.id as string);
    if (!Number.isFinite(convId)) return res.status(400).json({ message: "معرف محادثة غير صالح" });

    const conv = await verifyConversationOwnership(convId, req.user!.id, req.user!.company_id);
    if (!conv) return res.status(404).json({ message: "المحادثة غير موجودة" });

    await db.delete(copilotMessages).where(eq(copilotMessages.conversation_id, convId));
    await db.delete(copilotConversations).where(eq(copilotConversations.id, convId));

    return res.json({ message: "تم حذف المحادثة" });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في حذف المحادثة" });
  }
});

router.patch("/copilot/conversations/:id/pin", authMiddleware, async (req, res) => {
  try {
    const convId = parseInt(req.params.id as string);
    if (!Number.isFinite(convId)) return res.status(400).json({ message: "معرف محادثة غير صالح" });

    const conv = await verifyConversationOwnership(convId, req.user!.id, req.user!.company_id);
    if (!conv) return res.status(404).json({ message: "المحادثة غير موجودة" });

    const newPinned = !conv.is_pinned;
    await db.update(copilotConversations)
      .set({ is_pinned: newPinned })
      .where(eq(copilotConversations.id, convId));

    return res.json({ is_pinned: newPinned });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ" });
  }
});

router.post("/copilot/conversations/:id/messages", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const userId = req.user!.id;
    const convId = parseInt(req.params.id as string);
    if (!Number.isFinite(convId)) return res.status(400).json({ message: "معرف محادثة غير صالح" });

    const { content } = req.body;
    if (!content || typeof content !== "string" || content.trim().length === 0) {
      return res.status(400).json({ message: "محتوى الرسالة مطلوب" });
    }

    const conv = await verifyConversationOwnership(convId, userId, companyId);
    if (!conv) return res.status(404).json({ message: "المحادثة غير موجودة" });

    await db.insert(copilotMessages).values({
      conversation_id: convId,
      role: "user",
      content: content.trim(),
    });

    const prevMessages = await db
      .select()
      .from(copilotMessages)
      .where(eq(copilotMessages.conversation_id, convId))
      .orderBy(copilotMessages.created_at);

    const ticketStats = await db
      .select({ total: count() })
      .from(tickets)
      .where(eq(tickets.company_id, companyId));

    const openTickets = await db
      .select({ total: count() })
      .from(tickets)
      .where(and(eq(tickets.company_id, companyId), eq(tickets.status, "open")));

    const [companySettings] = await db.select({ company_info: settings.company_info }).from(settings).where(eq(settings.company_id, companyId));
    const companyInfoBlock = companySettings?.company_info
      ? `\n--- معلومات الشركة ---\n${companySettings.company_info}\n`
      : "";

    const systemContext = `أنت "سند"، المساعد الذكي لنظام ميلن للدعم الفني.
أنت تتحدث مع ${req.user!.full_name} (${req.user!.role}).
تستطيع الإجابة على أي سؤال عن النظام والبيانات.

--- إحصائيات سريعة ---
إجمالي التذاكر: ${ticketStats[0]?.total ?? 0}
التذاكر المفتوحة: ${openTickets[0]?.total ?? 0}
${companyInfoBlock}
تذكر:
- أجب دائماً باللغة العربية
- كن ودوداً ومختصراً
- إذا سُئلت عن بيانات لا تملكها، أخبر المستخدم بصدق
- لا تجب على أسئلة لا تخص نظام الدعم أو منتجات الشركة`;

    const conversationHistory = prevMessages
      .map((m) => `${m.role === "user" ? "المستخدم" : "سند"}: ${m.content}`)
      .join("\n");

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    await streamAIRequest(
      {
        companyId,
        taskType: "copilot",
        userId,
        systemPrompt: systemContext,
        prompt: conversationHistory + `\nالمستخدم: ${content.trim()}`,
      },
      (text) => {
        res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
      },
      async (fullText) => {
        await db.insert(copilotMessages).values({
          conversation_id: convId,
          role: "assistant",
          content: fullText,
        });

        await db
          .update(copilotConversations)
          .set({ updated_at: new Date(), title: content.substring(0, 50) })
          .where(eq(copilotConversations.id, convId));

        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      },
    );
  } catch (e: unknown) {
    if (!res.headersSent) {
      return res.status(500).json({ message: "حدث خطأ في معالجة الرسالة" });
    }
    res.end();
  }
});

export default router;
