import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { aiProviderConfigs, aiTaskConfigs } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";
import { getAvailableModels, getCostTier, testProviderConnection, encryptApiKey, type AITaskType } from "../services/ai-router";

const router: IRouter = Router();

const VALID_PROVIDERS = ["gemini", "claude", "deepseek"] as const;
const VALID_MODELS: Record<string, string[]> = {
  gemini: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-3-flash-preview", "gemini-3-pro-preview", "gemini-3.1-pro-preview"],
  claude: ["claude-haiku-4-5", "claude-sonnet-4-6", "claude-opus-4-6"],
  deepseek: ["deepseek-chat", "deepseek-reasoner"],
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

    const providers = ["gemini", "claude", "deepseek"].map((p) => {
      const existing = configs.find((c) => c.provider === p);
      return {
        provider: p,
        is_enabled: existing?.is_enabled ?? (p === "gemini"),
        has_api_key: p === "gemini" ? true : !!existing?.api_key_encrypted,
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
    const { api_key, is_enabled } = req.body;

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

    const encryptedKey = api_key ? encryptApiKey(api_key) : undefined;

    if (existing) {
      const updateData: Record<string, unknown> = { updated_at: new Date() };
      if (encryptedKey !== undefined) updateData.api_key_encrypted = encryptedKey;
      if (is_enabled !== undefined) updateData.is_enabled = is_enabled;

      await db
        .update(aiProviderConfigs)
        .set(updateData)
        .where(eq(aiProviderConfigs.id, existing.id));
    } else {
      await db.insert(aiProviderConfigs).values({
        company_id: companyId,
        provider,
        api_key_encrypted: encryptedKey || null,
        is_enabled: is_enabled ?? false,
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
    const { api_key } = req.body;
    const result = await testProviderConnection(provider, api_key);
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

    const tasks = Object.entries(AI_TASK_LABELS).map(([taskType, label]) => {
      const existing = configs.find((c) => c.task_type === taskType);
      return {
        task_type: taskType,
        label,
        provider: existing?.provider ?? "gemini",
        model: existing?.model ?? "gemini-2.5-flash",
        is_enabled: existing?.is_enabled ?? true,
        cost_tier: getCostTier(existing?.model ?? "gemini-2.5-flash"),
      };
    });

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

export default router;
