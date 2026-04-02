import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { tickets, notes, knowledgeBaseArticles, cannedResponses } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";
import { routeAIRequest } from "../services/ai-router";
import { buildSuggestReplySanadPolicyBlock } from "../prompts/sanad-system-prompt";

const router: IRouter = Router();

function aiRouteErrorPayload(e: unknown, defaultMessageAr: string): { message: string; detail?: string } {
  const detail = e instanceof Error ? e.message : typeof e === "string" ? e : undefined;
  if (process.env.NODE_ENV !== "production" && detail) {
    return { message: defaultMessageAr, detail };
  }
  return { message: defaultMessageAr };
}

async function getKnowledgeContext(companyId: number): Promise<string> {
  const articles = await db
    .select({ title: knowledgeBaseArticles.title, content: knowledgeBaseArticles.content })
    .from(knowledgeBaseArticles)
    .where(and(eq(knowledgeBaseArticles.company_id, companyId), eq(knowledgeBaseArticles.is_published, true)));

  if (articles.length === 0) return "";

  return "\n\n--- قاعدة المعرفة ---\n" +
    articles.map((a) => `### ${a.title}\n${a.content}`).join("\n\n");
}

async function getCannedContext(companyId: number): Promise<string> {
  const responses = await db
    .select({ title: cannedResponses.title, content: cannedResponses.content })
    .from(cannedResponses)
    .where(eq(cannedResponses.company_id, companyId));

  if (responses.length === 0) return "";

  return "\n\n--- الردود الجاهزة ---\n" +
    responses.map((r) => `- ${r.title}: ${r.content}`).join("\n");
}

router.post("/ai/classify", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { subject, description, customer_name } = req.body;

    const knowledgeCtx = await getKnowledgeContext(companyId);

    const response = await routeAIRequest({
      companyId,
      taskType: "classify",
      userId: req.user!.id,
      jsonMode: true,
      systemPrompt: `أنت "سند"، مساعد ذكي لتصنيف تذاكر الدعم الفني. صنف التذكرة التالية.
أجب بصيغة JSON فقط بالشكل التالي:
{
  "department": "الدعم الفني" أو "المبيعات" أو "الشحن والتوصيل",
  "priority": "low" أو "normal" أو "high" أو "urgent",
  "category": "فئة المشكلة",
  "tags": ["وسم1", "وسم2"],
  "confidence": "high" أو "medium" أو "low"
}${knowledgeCtx}`,
      prompt: `الموضوع: ${subject || "بدون موضوع"}\nالوصف: ${description || "بدون وصف"}\nاسم العميل: ${customer_name || "غير محدد"}`,
    });

    try {
      const parsed = JSON.parse(response.text);
      return res.json({ ...parsed, provider: response.provider, model: response.model });
    } catch {
      return res.json({ raw: response.text, provider: response.provider, model: response.model });
    }
  } catch (e: unknown) {
    console.error("[ai/classify]", e);
    return res.status(500).json(aiRouteErrorPayload(e, "حدث خطأ في التصنيف"));
  }
});

router.post("/ai/suggest-reply", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { ticket_id, context } = req.body;

    let ticketContext = context || "";
    let sanadPolicy = "";
    if (ticket_id) {
      const [ticket] = await db.select().from(tickets).where(and(eq(tickets.id, ticket_id), eq(tickets.company_id, companyId)));
      if (ticket) {
        ticketContext = `الموضوع: ${ticket.subject}\nالوصف: ${ticket.description}\nالحالة: ${ticket.status}\nالأولوية: ${ticket.priority}`;

        const ticketNotes = await db
          .select()
          .from(notes)
          .where(eq(notes.ticket_id, ticket_id))
          .orderBy(desc(notes.created_at));

        if (ticketNotes.length > 0) {
          ticketContext += "\n\nالردود السابقة:\n" +
            ticketNotes.slice(0, 5).map((n) => `[${n.type}] ${n.content}`).join("\n");
        }

        sanadPolicy = await buildSuggestReplySanadPolicyBlock(companyId, {
          customer_name: ticket.customer_name,
          status: ticket.status,
          subject: ticket.subject,
          description: ticket.description,
        });
      }
    }

    const knowledgeCtx = await getKnowledgeContext(companyId);
    const cannedCtx = await getCannedContext(companyId);

    const response = await routeAIRequest({
      companyId,
      taskType: "suggest_reply",
      userId: req.user!.id,
      ticketId: ticket_id,
      jsonMode: true,
      systemPrompt: `أنت "سند"، مساعد ذكي لفريق الدعم. اقترح رداً مناسباً على التذكرة.
الرد يجب أن يكون احترافياً وودوداً ويتبع سياسة العلامة في القسم الطويل أدناه عند توجيهه للعميل النهائي.
إذا وجدت رداً جاهزاً مناسباً، اقترحه مع تعديلات.
أجب بصيغة JSON:
{
  "suggested_reply": "نص الرد المقترح",
  "confidence": "high" أو "medium" أو "low",
  "canned_response_used": "عنوان الرد الجاهز إن وُجد أو null",
  "notes": "ملاحظات للوكيل"
}${sanadPolicy}${knowledgeCtx}${cannedCtx}`,
      prompt: ticketContext,
    });

    try {
      const parsed = JSON.parse(response.text);
      return res.json({ ...parsed, provider: response.provider, model: response.model });
    } catch {
      return res.json({ suggested_reply: response.text, confidence: "medium", provider: response.provider, model: response.model });
    }
  } catch (e: unknown) {
    console.error("[ai/suggest-reply]", e);
    return res.status(500).json(aiRouteErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.post("/ai/summarize", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { ticket_id, text: inputText } = req.body;

    let content = inputText || "";
    if (ticket_id) {
      const [ticket] = await db.select().from(tickets).where(and(eq(tickets.id, ticket_id), eq(tickets.company_id, companyId)));
      if (ticket) {
        content = `الموضوع: ${ticket.subject}\nالوصف: ${ticket.description}`;
        const ticketNotes = await db.select().from(notes).where(eq(notes.ticket_id, ticket_id)).orderBy(notes.created_at);
        if (ticketNotes.length > 0) {
          content += "\n\nالردود:\n" + ticketNotes.map((n) => `[${n.type}] ${n.content}`).join("\n");
        }
      }
    }

    const response = await routeAIRequest({
      companyId,
      taskType: "summarize",
      userId: req.user!.id,
      ticketId: ticket_id,
      systemPrompt: `أنت "سند". لخص المحادثة التالية بجملتين مختصرتين باللغة العربية. ركز على المشكلة والحل إن وُجد.`,
      prompt: content,
    });

    return res.json({ summary: response.text, provider: response.provider, model: response.model });
  } catch (e: unknown) {
    console.error("[ai/summarize]", e);
    return res.status(500).json(aiRouteErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.post("/ai/sentiment", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { text: inputText, ticket_id } = req.body;

    const response = await routeAIRequest({
      companyId,
      taskType: "sentiment",
      userId: req.user!.id,
      ticketId: ticket_id,
      jsonMode: true,
      systemPrompt: `أنت "سند". حلل مشاعر العميل من النص التالي.
أجب بصيغة JSON:
{
  "sentiment": "angry" أو "neutral" أو "satisfied",
  "label_ar": "غاضب" أو "محايد" أو "راضي",
  "score": رقم من 0 إلى 100,
  "reason": "سبب التقييم باختصار"
}`,
      prompt: inputText,
    });

    try {
      const parsed = JSON.parse(response.text);
      return res.json({ ...parsed, provider: response.provider, model: response.model });
    } catch {
      return res.json({ sentiment: "neutral", label_ar: "محايد", score: 50, provider: response.provider });
    }
  } catch (e: unknown) {
    console.error("[ai/sentiment]", e);
    return res.status(500).json(aiRouteErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.post("/ai/improve-text", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { text: inputText } = req.body;

    const response = await routeAIRequest({
      companyId,
      taskType: "improve_text",
      userId: req.user!.id,
      systemPrompt: `أنت "سند". حسّن صياغة النص التالي ليكون أكثر احترافية ووضوحاً باللغة العربية. أعد النص المحسّن فقط بدون شرح.`,
      prompt: inputText,
    });

    return res.json({ improved_text: response.text, provider: response.provider, model: response.model });
  } catch (e: unknown) {
    console.error("[ai/improve-text]", e);
    return res.status(500).json(aiRouteErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.post("/ai/translate", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { text: inputText, target_language } = req.body;

    const response = await routeAIRequest({
      companyId,
      taskType: "translate",
      userId: req.user!.id,
      systemPrompt: `أنت "سند". ترجم النص التالي إلى ${target_language || "العربية"}. أعد الترجمة فقط بدون شرح.`,
      prompt: inputText,
    });

    return res.json({ translated_text: response.text, provider: response.provider, model: response.model });
  } catch (e: unknown) {
    console.error("[ai/translate]", e);
    return res.status(500).json(aiRouteErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.post("/ai/detect-escalation", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { text: inputText, ticket_id } = req.body;

    const response = await routeAIRequest({
      companyId,
      taskType: "detect_escalation",
      userId: req.user!.id,
      ticketId: ticket_id,
      jsonMode: true,
      systemPrompt: `أنت "سند". حلل المحادثة وحدد هل تحتاج تصعيد للمشرف.
أجب بصيغة JSON:
{
  "needs_escalation": true أو false,
  "reason": "سبب التصعيد",
  "urgency": "high" أو "medium" أو "low"
}`,
      prompt: inputText,
    });

    try {
      const parsed = JSON.parse(response.text);
      return res.json({ ...parsed, provider: response.provider, model: response.model });
    } catch {
      return res.json({ needs_escalation: false, reason: "", provider: response.provider });
    }
  } catch (e: unknown) {
    console.error("[ai/detect-escalation]", e);
    return res.status(500).json(aiRouteErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

export default router;
