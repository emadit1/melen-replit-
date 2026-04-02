import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { copilotConversations, copilotMessages, tickets } from "@workspace/db";
import { eq, and, desc, count, sql } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";
import { streamAIRequest, flattenGeminiSdkErrorMessage } from "../services/ai-router";
import { buildCopilotSanadSystemPrompt } from "../prompts/sanad-system-prompt";
import { buildCopilotSallaCatalogBlock } from "../services/salla-catalog-context";
import { clipContextPrompt, getCopilotKnowledgeBlock } from "../services/copilot-context-blocks";

const router: IRouter = Router();

/** نص آمن للواجهة — بدون JSON خام يُقطع فينتج `عذراً، {` */
function toClientErrorMessage(e: unknown): string {
  let raw = e instanceof Error ? e.message : String(e);
  raw = raw.trim();
  if (!raw) return "تعذّر إكمال الرد. تحقق من مفتاح الذكاء أو إعدادات المزود.";
  const t = raw.startsWith("{") ? flattenGeminiSdkErrorMessage(raw) : raw;
  if (!t) return "تعذّر إكمال الرد. تحقق من مفتاح الذكاء أو إعدادات المزود.";
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t) as { error?: { message?: string }; message?: string };
      const m = j.error?.message || j.message;
      if (m && typeof m === "string") {
        return m.length > 900 ? `${m.slice(0, 900)}…` : m;
      }
    } catch {
      /* ليس JSON صالحاً */
    }
  }
  const noJsonTail = t.replace(/\{[\s\S]*$/, "").trim();
  if (noJsonTail.length >= 12 && noJsonTail.length < t.length) {
    return noJsonTail.length > 900 ? `${noJsonTail.slice(0, 900)}…` : noJsonTail;
  }
  const out = t.length > 900 ? `${t.slice(0, 900)}…` : t;
  if (out.trim().startsWith("{")) {
    return "خطأ من مزود الذكاء. جرّب COPILOT_GEMINI_MODEL=gemini-2.0-flash في .env أو راجع سجل الخادم.";
  }
  return out;
}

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

    const allMessages = await db
      .select()
      .from(copilotMessages)
      .where(eq(copilotMessages.conversation_id, convId))
      .orderBy(copilotMessages.created_at);

    /** آخر 24 رسالة + تقليل خطر تجاوز حدود المزود (طلبات طويلة كانت تسبب 400/JSON خام) */
    const prevMessages = allMessages.slice(-24);

    const ticketStats = await db
      .select({ total: count() })
      .from(tickets)
      .where(eq(tickets.company_id, companyId));

    const openTickets = await db
      .select({ total: count() })
      .from(tickets)
      .where(and(eq(tickets.company_id, companyId), eq(tickets.status, "open")));

    let systemContext: string;
    try {
      systemContext = await buildCopilotSanadSystemPrompt(
        companyId,
        { full_name: req.user!.full_name, role: req.user!.role },
        { total: ticketStats[0]?.total ?? 0, open: openTickets[0]?.total ?? 0 },
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      console.error("[copilot] buildCopilotSanadSystemPrompt failed — using minimal prompt", msg);
      systemContext =
        `أنت «سند»، مساعد دعم عربي داخل لوحة ميلن للموظفين.\n` +
        `تعذّر تحميل «سياسة العلامة» الكاملة من الإعدادات؛ أجب باختصار ومهنية بالعربية، واستخدم قاعدة المعرفة أدناه عند الصلة.\n`;
    }

    /** كتلة سلة قبل قاعدة المعرفة حتى لا يخلط النموذج مقالات KB مع جداول API، ويُفضّل الأسعار الظاهرة في skus للمنتجات ذات المتغيرات */
    try {
      const sallaBlock = await buildCopilotSallaCatalogBlock(companyId, {
        userMessage: content.trim(),
      });
      if (sallaBlock) {
        systemContext += sallaBlock;
        systemContext +=
          "\n\n--- تذكير نهائي (Copilot) ---\n" +
          "قسم «متجر سلة» أعلاه = **API سلة** فقط (ليس قاعدة المعرفة). لا تقل «شفت في قاعدة المعرفة» أبداً لبيانات منتج. " +
          "إذا وُجدت أسعار/مخزون في سطر متغيرات أو SKU أو عبارة «يبدأ من» أو أرقام مع SAR/ر.س فهي بيانات كافية — انقلها كدعم فني/مبيعات ولا تعتذر عن «عدم وجود سعر». " +
          "لخص للموظف بلغة حية: السعر، الرابط إن وُجد، طريقة الطلب (فتح رابط المنتج أو التصفح في التصنيف)، من دون تحويل تلقائي للهاتف إلا إن نقص السياق فعلاً. " +
          "لا تستخدم قوالب تنكر المعلومات إذا ظهرت أرقام أو روابط في قسم سلة.\n";
      }
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      console.warn("[copilot] Salla catalog context skipped:", m.slice(0, 200));
    }

    systemContext += await getCopilotKnowledgeBlock(companyId);
    if (systemContext.length > 56_000) {
      systemContext = `${systemContext.slice(0, 56_000)}\n\n[… تم اختصار تعليمات النظام وقاعدة المعرفة لتفادي تجاوز حد النموذج]`;
    }

    let conversationHistory = prevMessages
      .map((m) => `${m.role === "user" ? "المستخدم" : "سند"}: ${m.content}`)
      .join("\n");
    conversationHistory = clipContextPrompt(conversationHistory, 48_000);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    await streamAIRequest(
      {
        companyId,
        taskType: "copilot",
        userId,
        systemPrompt: systemContext,
        prompt: conversationHistory,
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
    return;
  } catch (e: unknown) {
    const detail = e instanceof Error ? e.message : String(e);
    console.error("[copilot/messages]", detail);
    const safe = toClientErrorMessage(e);
    if (!res.headersSent) {
      return res.status(500).json({
        message: "حدث خطأ في معالجة الرسالة",
        detail: safe,
      });
    }
    try {
      res.write(`data: ${JSON.stringify({ error: true, message: safe })}\n\n`);
    } catch {
      /* ignore */
    }
    res.end();
    return;
  }
});

export default router;
