import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { telegramMessages, users, settings } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";
import {
  generateTelegramSanadReply,
  TELEGRAM_SANAD_FALLBACK_MESSAGE,
  TELEGRAM_SANAD_GENERATION_TIMEOUT_MS,
  TELEGRAM_SANAD_TIMEOUT_MESSAGE,
} from "../services/telegram-sanad-reply";
import { getPublicAppBaseUrlFromEnv, normalizePublicBaseUrlInput } from "../utils/public-base-url";

async function ensureTelegramSanadColumn(): Promise<void> {
  try {
    await db.execute(
      sql`ALTER TABLE settings ADD COLUMN IF NOT EXISTS telegram_sanad_auto_reply boolean DEFAULT false`,
    );
  } catch {
    /* ignore */
  }
}

const router: IRouter = Router();

/** للواجهة على localhost: يعرض نطاق HTTPS المعرّف على الخادم (PUBLIC_APP_URL / Replit / …) */
router.get("/telegram/suggested-public-base", authMiddleware, requireRole("admin"), async (_req, res) => {
  try {
    const base_url = getPublicAppBaseUrlFromEnv();
    return res.json({ base_url });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ" });
  }
});

function tgApi(token: string, method: string, body?: Record<string, unknown>) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function tgApiGet(token: string, method: string) {
  const url = `https://api.telegram.org/bot${token}/${method}`;
  return fetch(url);
}

async function getTelegramToken(companyId: number): Promise<string | null> {
  const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
  return row?.telegram_bot_token?.trim() || process.env.TELEGRAM_BOT_TOKEN || null;
}

/** يتجنّب اعتبار النص "false" في JS قيمة حقيقية (Boolean("false") === true) */
function isSanadAutoReplyEnabled(v: unknown): boolean {
  if (v === true || v === 1) return true;
  if (v === false || v === 0 || v === null || v === undefined) return false;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    if (s === "false" || s === "0" || s === "no" || s === "f") return false;
    if (s === "true" || s === "1" || s === "yes" || s === "t") return true;
  }
  return false;
}

/** ويبهوك بوت تليجرام — بدون JWT؛ التعرف عبر secret في المسار */
router.post("/telegram/webhook/:secret", async (req, res) => {
  try {
    await ensureTelegramSanadColumn();
    const secret = req.params.secret as string;
    if (!secret || secret.length < 8) {
      return res.sendStatus(400);
    }

    const [match] = await db
      .select({
        company_id: settings.company_id,
        telegram_sanad_auto_reply: settings.telegram_sanad_auto_reply,
      })
      .from(settings)
      .where(eq(settings.telegram_webhook_secret, secret));

    if (!match) {
      return res.sendStatus(404);
    }

    const companyId = match.company_id;
    const sanadAutoReplyEnabled = isSanadAutoReplyEnabled(match.telegram_sanad_auto_reply);
    type TgMsg = {
      message_id?: number;
      text?: string;
      caption?: string;
      chat?: { id?: number; type?: string };
      from?: { is_bot?: boolean; first_name?: string; last_name?: string; username?: string };
    };
    const body = req.body as { message?: TgMsg; edited_message?: TgMsg };
    /** تليجرام يرسل `message` أو `edited_message` */
    const msg = body.message ?? body.edited_message;
    if (msg?.chat?.id != null) {
      const chatId = String(msg.chat.id);
      const name =
        [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ").trim() ||
        msg.from?.username ||
        "";
      const text =
        typeof msg.text === "string"
          ? msg.text
          : typeof msg.caption === "string"
            ? msg.caption
            : "(رسالة غير نصية)";

      await db.insert(telegramMessages).values({
        company_id: companyId,
        tg_message_id: msg.message_id != null ? String(msg.message_id) : undefined,
        chat_id: chatId,
        from_name: name || undefined,
        body: text,
        direction: "in",
        is_read: false,
      });

      const fromBot = msg.from?.is_bot === true;
      const wantSanad =
        sanadAutoReplyEnabled && !fromBot && text !== "(رسالة غير نصية)" && text.trim().length > 0;

      if (!wantSanad && !fromBot && text !== "(رسالة غير نصية)" && text.trim().length > 0) {
        console.log("[telegram/webhook] sanad skipped", {
          companyId,
          chatId,
          sanadAutoReplyEnabled,
          rawFlag: match.telegram_sanad_auto_reply,
        });
      }

      if (wantSanad) {
        try {
          let replyText: string;
          try {
            replyText = await Promise.race([
              generateTelegramSanadReply(companyId, text.trim(), chatId),
              new Promise<never>((_, rej) =>
                setTimeout(() => rej(new Error("telegram-sanad-timeout")), TELEGRAM_SANAD_GENERATION_TIMEOUT_MS),
              ),
            ]);
          } catch (raceErr: unknown) {
            const isTimeout = raceErr instanceof Error && raceErr.message === "telegram-sanad-timeout";
            replyText = isTimeout ? TELEGRAM_SANAD_TIMEOUT_MESSAGE : TELEGRAM_SANAD_FALLBACK_MESSAGE;
            if (!isTimeout) {
              console.error("[telegram/sanad-auto] generation:", raceErr instanceof Error ? raceErr.message : String(raceErr));
            }
          }

          const token = await getTelegramToken(companyId);
          if (!token) {
            console.error("[telegram/webhook] missing telegram_bot_token; cannot send reply", { companyId, chatId });
          } else {
            const tgRes = await tgApi(token, "sendMessage", {
              chat_id: chatId,
              text: replyText,
            });
            const tgData = (await tgRes.json()) as { ok?: boolean; description?: string };
            if (!tgRes.ok) {
              console.error("[telegram/sanad-auto] sendMessage:", tgData);
            } else {
              await db.insert(telegramMessages).values({
                company_id: companyId,
                chat_id: chatId,
                body: replyText,
                direction: "out",
                is_read: true,
              });
            }
          }
        } catch (e: unknown) {
          console.error("[telegram/sanad-auto]", e instanceof Error ? e.message : String(e));
        }
      }
    }

    return res.json({ ok: true });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[telegram/webhook]", msg);
    return res.status(500).json({ message: msg });
  }
});

router.get("/telegram/messages", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { conv_status, assigned_to } = req.query;

    const conversations = await db.execute(sql`
      SELECT DISTINCT ON (chat_id)
        chat_id as phone,
        COALESCE(
          from_name,
          (SELECT t3.from_name FROM telegram_messages t3
           WHERE t3.chat_id = telegram_messages.chat_id
             AND t3.company_id = ${companyId}
             AND t3.from_name IS NOT NULL
           ORDER BY t3.created_at DESC LIMIT 1)
        ) as name,
        body as last_message,
        created_at as last_message_time,
        conv_status,
        assigned_to,
        ticket_id,
        (SELECT COUNT(*) FROM telegram_messages t2 WHERE t2.chat_id = telegram_messages.chat_id AND t2.is_read = false AND t2.company_id = ${companyId})::int as unread_count,
        (SELECT full_name FROM users WHERE users.id = telegram_messages.assigned_to) as assigned_to_name
      FROM telegram_messages
      WHERE company_id = ${companyId}
        ${conv_status ? sql`AND conv_status = ${conv_status as string}` : sql``}
        ${assigned_to ? sql`AND assigned_to = ${parseInt(assigned_to as string, 10)}` : sql``}
      ORDER BY chat_id, created_at DESC
    `);

    return res.json(conversations.rows || []);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.get("/telegram/messages/:chatId", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const chatId = decodeURIComponent(req.params.chatId as string);

    const messages = await db
      .select({
        id: telegramMessages.id,
        wa_id: telegramMessages.tg_message_id,
        from_number: telegramMessages.chat_id,
        from_name: telegramMessages.from_name,
        body: telegramMessages.body,
        direction: telegramMessages.direction,
        conv_status: telegramMessages.conv_status,
        conv_tags: telegramMessages.conv_tags,
        assigned_to: telegramMessages.assigned_to,
        assigned_to_name: users.full_name,
        is_note: telegramMessages.is_note,
        is_read: telegramMessages.is_read,
        ticket_id: telegramMessages.ticket_id,
        created_at: telegramMessages.created_at,
      })
      .from(telegramMessages)
      .leftJoin(users, eq(telegramMessages.assigned_to, users.id))
      .where(and(eq(telegramMessages.chat_id, chatId), eq(telegramMessages.company_id, companyId)))
      .orderBy(telegramMessages.created_at);

    await db
      .update(telegramMessages)
      .set({ is_read: true })
      .where(and(eq(telegramMessages.chat_id, chatId), eq(telegramMessages.company_id, companyId)));

    return res.json(
      messages.map((m) => ({
        ...m,
        created_at: m.created_at.toISOString(),
      })),
    );
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.post("/telegram/send", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = req.body as { chat_id?: string; message?: string };
    const chatId = body.chat_id?.trim();
    const text = body.message?.trim();
    if (!chatId || !text) {
      return res.status(400).json({ message: "chat_id والرسالة مطلوبان" });
    }

    /** مثل واتساب: نحفظ الرسالة في DB حتى لو فشل إرسال Telegram (مفتاح/حظر/دردشة) حتى يظهر رد الوكيل في الواجهة */
    let telegramApiWarning: string | undefined;
    const token = await getTelegramToken(companyId);
    if (token) {
      const tgRes = await tgApi(token, "sendMessage", {
        chat_id: chatId,
        text,
      });
      const tgData = (await tgRes.json()) as { ok?: boolean; description?: string };
      if (!tgRes.ok) {
        console.error("[telegram/send] Telegram API error:", tgData);
        telegramApiWarning = tgData.description || "فشل إرسال تليجرام";
      }
    }

    const [msg] = await db
      .insert(telegramMessages)
      .values({
        company_id: companyId,
        chat_id: chatId,
        body: text,
        direction: "out",
        is_read: true,
      })
      .returning();

    return res.json({
      ...msg,
      created_at: msg.created_at.toISOString(),
      ...(telegramApiWarning ? { warning: telegramApiWarning } : {}),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.patch("/telegram/conversations/:chatId/status", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const chatId = decodeURIComponent(req.params.chatId as string);
    const { status } = req.body as { status?: string };

    await db
      .update(telegramMessages)
      .set({ conv_status: status })
      .where(and(eq(telegramMessages.chat_id, chatId), eq(telegramMessages.company_id, companyId)));

    return res.json({ message: "تم تحديث حالة المحادثة" });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.patch("/telegram/conversations/:chatId/assign", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const chatId = decodeURIComponent(req.params.chatId as string);
    const { assigned_to } = req.body as { assigned_to?: number };

    await db
      .update(telegramMessages)
      .set({ assigned_to })
      .where(and(eq(telegramMessages.chat_id, chatId), eq(telegramMessages.company_id, companyId)));

    return res.json({ message: "تم تعيين المحادثة" });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.post("/telegram/send-test", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const [settingsRow] = await db.select().from(settings).where(eq(settings.company_id, companyId));
    const token = settingsRow?.telegram_bot_token || process.env.TELEGRAM_BOT_TOKEN;
    const testChat = settingsRow?.telegram_test_chat_id?.trim();

    if (!testChat) {
      return res.status(400).json({ message: "حدد معرف دردشة الاختبار (telegram_test_chat_id) في الإعدادات" });
    }
    if (!token) {
      return res.status(400).json({ message: "رمز البوت غير مُعد" });
    }

    const tgRes = await tgApi(token, "sendMessage", {
      chat_id: testChat,
      text: "رسالة تجريبية من نظام ميلين — Telegram test",
    });
    const tgData = (await tgRes.json()) as { ok?: boolean; description?: string };
    if (!tgRes.ok) {
      return res.status(400).json({ message: "فشل الإرسال التجريبي", details: tgData });
    }
    return res.json({ message: "تم الإرسال", data: tgData });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

/** حالة الويبهوك المسجّلة عند تليجرام (للتحقق بعد setWebhook) */
router.get("/telegram/webhook-info", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
    const token = row?.telegram_bot_token?.trim() || process.env.TELEGRAM_BOT_TOKEN;
    if (!token) {
      return res.status(400).json({ message: "رمز البوت غير مُعد" });
    }
    const tgRes = await tgApiGet(token, "getWebhookInfo");
    const tgData = (await tgRes.json()) as Record<string, unknown>;
    return res.json(tgData);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.post("/telegram/set-webhook", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = req.body as { public_base_url?: string };
    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
    const token = row?.telegram_bot_token?.trim();
    const secret = row?.telegram_webhook_secret?.trim();
    if (!token || !secret) {
      return res.status(400).json({ message: "احفظ رمز البوت أولاً ليُنشأ مسار الويبهوك" });
    }

    const rawBase =
      (body.public_base_url || "").trim() || getPublicAppBaseUrlFromEnv() || "";
    const base = normalizePublicBaseUrlInput(rawBase).replace(/\/$/, "");
    if (!base) {
      return res.status(400).json({
        message:
          "أرسل public_base_url في الطلب (مثل https://your-domain.com) أو عيّن PUBLIC_APP_URL على الخادم، أو الصق رابط ngrok في إعدادات تليجرام بالواجهة.",
      });
    }
    if (!/^https:\/\//i.test(base)) {
      return res.status(400).json({
        message:
          "ويبهوك تليجرام يتطلب https:// — الصق رابط ngrok فقط (مثل https://xxxx.ngrok-free.dev) دون سطر الطرفية مع -> localhost.",
      });
    }

    const webhookUrl = `${base}/api/telegram/webhook/${secret}`;
    const tgRes = await tgApi(token, "setWebhook", { url: webhookUrl });
    const tgData = (await tgRes.json()) as { ok?: boolean; description?: string };
    if (!tgRes.ok) {
      return res.status(400).json({ message: tgData.description || "فشل setWebhook", details: tgData });
    }
    return res.json({ message: "تم تسجيل الويبهوك", url: webhookUrl, data: tgData });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.post("/telegram/simulate-incoming", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = req.body ?? {};
    const chatId = (body.chat_id as string)?.trim() || String(1000000000 + Math.floor(Math.random() * 1e9));
    const name = (body.name as string)?.trim() || "مستخدم تجريبي";
    const message = (body.message as string)?.trim() || "مرحباً، أحتاج مساعدة";

    const [msg] = await db
      .insert(telegramMessages)
      .values({
        company_id: companyId,
        chat_id: chatId,
        from_name: name,
        body: message,
        direction: "in",
        conv_status: "open",
        is_read: false,
      })
      .returning();

    return res.json({
      ...msg,
      created_at: msg.created_at.toISOString(),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

export default router;
