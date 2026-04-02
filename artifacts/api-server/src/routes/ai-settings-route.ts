import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { aiProviderConfigs, aiTaskConfigs, settings } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";
import {
  getAvailableModels,
  getCostTier,
  getTaskConfig,
  testProviderConnection,
  encryptApiKey,
  type AITaskType,
} from "../services/ai-router";
import { buildSanadWhatsappCustomerServicePrompt } from "../prompts/sanad-whatsapp-customer-service-prompt";
import { loadCompanySanadPromptVars } from "../prompts/sanad-system-prompt";

const router: IRouter = Router();

const VALID_PROVIDERS = ["gemini", "claude", "deepseek", "xai"] as const;
const VALID_MODELS: Record<string, string[]> = {
  gemini: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-3-flash-preview", "gemini-3-pro-preview", "gemini-3.1-pro-preview"],
  claude: ["claude-haiku-4-5", "claude-sonnet-4-6", "claude-opus-4-6"],
  deepseek: ["deepseek-chat", "deepseek-reasoner"],
  xai: ["grok-3-latest", "grok-2-latest"],
};
const ALL_MODELS = Object.values(VALID_MODELS).flat();

const AI_TASK_LABELS: Record<string, string> = {
  classify: "التصنيف التلقائي",
  suggest_reply: "اقتراح الرد",
  summarize: "التلخيص",
  sentiment: "تحليل المشاعر",
  improve_text: "تحسين الصياغة",
  translate: "الترجمة",
  detect_duplicates: "كشف التكرار",
  detect_escalation: "كشف التصعيد",
  copilot: "المساعد سند",
  image_analysis: "تحليل الصور",
  auto_reply: "الرد التلقائي",
};

router.get("/ai/settings/providers", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const configs = await db
      .select()
      .from(aiProviderConfigs)
      .where(eq(aiProviderConfigs.company_id, companyId));

    const providers = ["gemini", "claude", "deepseek", "xai"].map((p) => {
      const existing = configs.find((c) => c.provider === p);
      return {
        provider: p,
        is_enabled: existing?.is_enabled ?? (p === "gemini"),
        has_api_key: !!existing?.api_key_encrypted,
        updated_at: existing?.updated_at?.toISOString(),
      };
    });

    return res.json(providers);
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
  }
});

router.patch("/ai/settings/providers/:provider", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const provider = req.params.provider as string;
    const rawKey = req.body?.api_key;
    const api_key = typeof rawKey === "string" ? rawKey.trim() : rawKey;
    const { is_enabled } = req.body;

    if (!VALID_PROVIDERS.includes(provider as typeof VALID_PROVIDERS[number])) {
      return res.status(400).json({ message: "مزود غير صالح" });
    }

    if (provider === "gemini" && is_enabled === false) {
      return res.status(400).json({ message: "لا يمكن تعطيل مزود Gemini لأنه مدمج مع النظام" });
    }

    const [existing] = await db
      .select()
      .from(aiProviderConfigs)
      .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, provider)));

    const encryptedKey = api_key && typeof api_key === "string" ? encryptApiKey(api_key) : undefined;

    if (existing) {
      const updateData: Record<string, unknown> = { updated_at: new Date() };
      if (encryptedKey !== undefined) updateData.api_key_encrypted = encryptedKey;
      if (is_enabled !== undefined) updateData.is_enabled = is_enabled;

      await db
        .update(aiProviderConfigs)
        .set(updateData)
        .where(eq(aiProviderConfigs.id, existing.id));
    } else {
      const defaultEnabled =
        is_enabled !== undefined ? is_enabled : provider === "gemini" || !!encryptedKey;
      await db.insert(aiProviderConfigs).values({
        company_id: companyId,
        provider,
        api_key_encrypted: encryptedKey || null,
        is_enabled: defaultEnabled,
      });
    }

    return res.json({ message: "تم حفظ إعدادات المزود" });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
  }
});

router.post("/ai/settings/providers/:provider/test", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const provider = req.params.provider as string;
    const raw = req.body?.api_key;
    const api_key = typeof raw === "string" ? raw.trim() : raw;
    const result = await testProviderConnection(provider, api_key, req.user!.company_id);
    return res.json(result);
  } catch (e: unknown) {
    return res.status(500).json({ success: false, message: "حدث خطأ في اختبار الاتصال" });
  }
});

router.get("/ai/settings/tasks", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const configs = await db
      .select()
      .from(aiTaskConfigs)
      .where(eq(aiTaskConfigs.company_id, companyId));

    const tasks = await Promise.all(
      Object.entries(AI_TASK_LABELS).map(async ([taskType, label]) => {
        const effective = await getTaskConfig(companyId, taskType as AITaskType);
        const existing = configs.find((c) => c.task_type === taskType);
        const modelForTier = effective.model;
        return {
          task_type: taskType,
          label,
          provider: effective.provider,
          model: effective.model,
          is_enabled: effective.isEnabled,
          cost_tier: getCostTier(modelForTier),
          /** القيم المحفوظة في DB (قد تختلف عند override مثل copilot + XAI_API_KEY) */
          db_provider: existing?.provider ?? null,
          db_model: existing?.model ?? null,
        };
      }),
    );

    return res.json(tasks);
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
  }
});

router.patch("/ai/settings/tasks/:taskType", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const taskType = req.params.taskType as string;
    const { provider, model, is_enabled } = req.body;

    if (!(taskType in AI_TASK_LABELS)) {
      return res.status(400).json({ message: "نوع مهمة غير صالح" });
    }
    if (provider !== undefined && !VALID_PROVIDERS.includes(provider as typeof VALID_PROVIDERS[number])) {
      return res.status(400).json({ message: "مزود غير صالح" });
    }
    if (model !== undefined && !ALL_MODELS.includes(model)) {
      return res.status(400).json({ message: "نموذج غير صالح" });
    }

    const [existing] = await db
      .select()
      .from(aiTaskConfigs)
      .where(and(eq(aiTaskConfigs.company_id, companyId), eq(aiTaskConfigs.task_type, taskType)));

    if (existing) {
      const updateData: Record<string, unknown> = {};
      if (provider !== undefined) updateData.provider = provider;
      if (model !== undefined) updateData.model = model;
      if (is_enabled !== undefined) updateData.is_enabled = is_enabled;

      await db
        .update(aiTaskConfigs)
        .set(updateData)
        .where(eq(aiTaskConfigs.id, existing.id));
    } else {
      await db.insert(aiTaskConfigs).values({
        company_id: companyId,
        task_type: taskType,
        provider: provider ?? "gemini",
        model: model ?? "gemini-2.5-flash",
        is_enabled: is_enabled ?? true,
      });
    }

    return res.json({ message: "تم حفظ إعدادات المهمة", cost_tier: getCostTier(model ?? "gemini-2.5-flash") });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
  }
});

router.get("/ai/settings/models", authMiddleware, async (_req, res) => {
  return res.json(getAvailableModels());
});

/** معاينة برومبت واتساب «سند» (Customer Service) مع استبدال {company_name} وغيرها من الإعدادات */
router.get("/ai/whatsapp-customer-service-prompt", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const defaults = await loadCompanySanadPromptVars(companyId);

    const q = req.query as Record<string, string | undefined>;
    const prompt = buildSanadWhatsappCustomerServicePrompt({
      company_name: q.company_name || defaults.company_name,
      company_bio: q.company_bio || defaults.company_bio,
      customer_name: q.customer_name || "(يُملأ عند كل محادثة عميل)",
      has_ticket: q.has_ticket === "true" ? "true" : q.has_ticket === "false" ? "false" : "false",
      customer_history: q.customer_history || "—",
    });

    return res.json({
      model_hint: "gpt-4o-mini",
      prompt,
      note: "استخدم هذا كنص system أو تعليمات أولية لسند عند ربط بوت واتساب. الأدوات (tools) يجب ربطها بـ APIs فعلية في الخلفية.",
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: e instanceof Error ? e.message : "خطأ" });
  }
});

export default router;
