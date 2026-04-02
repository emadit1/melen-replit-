import { db } from "@workspace/db";
import { tickets } from "@workspace/db";
import { count, eq } from "drizzle-orm";
import { buildTelegramSanadSystemPromptFull } from "../prompts/sanad-system-prompt";
import { routeAIRequest } from "./ai-router";

/** يُصدَّر للويبهوك عند المهلة أو الخطأ — يجب أن يرى المستخدم رسالة واضحة */
export const TELEGRAM_SANAD_FALLBACK_MESSAGE =
  "عذراً، تعذّر توليد رد سند الآن. جرّب مرة ثانية بعد لحظات.";

/** مهلة توليد الرد (تليجرام يقبل حتى ~60 ثانية للاستجابة على الويبهوك) */
export const TELEGRAM_SANAD_GENERATION_TIMEOUT_MS = 55_000;

export const TELEGRAM_SANAD_TIMEOUT_MESSAGE =
  "استغرق توليد الرد وقتاً طويلاً. جرّب رسالة أقصر أو أعد المحاولة بعد قليل.";

/**
 * نسخة خفيفة لضمان عمل مسار تليجرام دائماً حتى عند غياب ملفات/اعتمادات إضافية.
 * تحافظ على نفس التوقيع المستخدم في route/telegram.
 */
export async function generateTelegramSanadReply(
  companyId: number,
  userMessage: string,
  _chatId: string,
): Promise<string> {
  try {
    const ticketTotal = await db
      .select({ total: count() })
      .from(tickets)
      .where(eq(tickets.company_id, companyId));
    const ticketStats = { total: ticketTotal[0]?.total ?? 0, open: 0 };

    const systemPrompt = await buildTelegramSanadSystemPromptFull(companyId, ticketStats);
    const { text } = await routeAIRequest({
      companyId,
      taskType: "copilot",
      prompt: `العميل: ${userMessage}`,
      systemPrompt,
    });

    return text?.trim() || TELEGRAM_SANAD_FALLBACK_MESSAGE;
  } catch (e) {
    console.error("[telegram-sanad] generateTelegramSanadReply", e instanceof Error ? e.message : String(e));
    return TELEGRAM_SANAD_FALLBACK_MESSAGE;
  }
}

