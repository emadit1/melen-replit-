import { refreshAiEnvFromDisk, extractGroqGskFromEnvFiles } from "../load-env";
import { createGeminiClient } from "@workspace/integrations-gemini-ai";
import { db } from "@workspace/db";
import { aiTaskConfigs, aiUsageLogs, aiProviderConfigs } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import crypto from "crypto";

export type AITaskType =
  | "classify"
  | "suggest_reply"
  | "summarize"
  | "sentiment"
  | "improve_text"
  | "translate"
  | "detect_duplicates"
  | "detect_escalation"
  | "copilot"
  | "image_analysis"
  | "auto_reply";

export interface AIRequest {
  companyId: number;
  taskType: AITaskType;
  prompt: string;
  systemPrompt?: string;
  userId?: number;
  ticketId?: number;
  jsonMode?: boolean;
}

export interface AIResponse {
  text: string;
  provider: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
}

interface TaskConfig {
  provider: string;
  model: string;
  isEnabled: boolean;
}

interface DeepSeekResponse {
  choices?: Array<{ message?: { content?: string } }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

interface ClaudeResponse {
  content?: Array<{ text?: string }>;
  usage?: { input_tokens?: number; output_tokens?: number };
}

function getEncryptionKey(): string {
  const key = process.env.JWT_SECRET;
  if (!key) {
    throw new Error("JWT_SECRET environment variable is required for API key encryption");
  }
  return key;
}

export function encryptApiKey(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = crypto.scryptSync(getEncryptionKey(), "melen-ai-key-salt", 32);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const authTag = cipher.getAuthTag().toString("hex");
  return `gcm:${iv.toString("hex")}:${authTag}:${encrypted}`;
}

export function decryptApiKey(encrypted: string): string {
  if (encrypted.startsWith("gcm:")) {
    const parts = encrypted.split(":");
    if (parts.length !== 4) throw new Error("Invalid encrypted key format");
    const iv = Buffer.from(parts[1], "hex");
    const authTag = Buffer.from(parts[2], "hex");
    const key = crypto.scryptSync(getEncryptionKey(), "melen-ai-key-salt", 32);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(authTag);
    let decrypted = decipher.update(parts[3], "hex", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted;
  }
  return encrypted;
}

/**
 * أول `{…}` متوازن — يتجاهل الأقواس داخل سلاسل JSON.
 * يُستخدم عندما يكون `e.message` نصاً يبدأ بـ `{` لكنه ليس JSON كاملاً (قطع شبكة/حد طول).
 */
function extractBalancedJsonObject(s: string): string | null {
  const start = s.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === "\"") inStr = false;
      continue;
    }
    if (c === "\"") {
      inStr = true;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * الـ SDK يضع أحياناً `JSON.stringify(errorBody)` في `Error.message`.
 * أحياناً لا يوجد `error.message` نصي — فقط code/status/details — فيجب عرضها بدل إخفاء السبب.
 */
export function flattenGeminiSdkErrorMessage(raw: string): string {
  const t = raw.trim();
  if (!t.startsWith("{")) return raw;
  try {
    const j = JSON.parse(t) as {
      error?: { message?: unknown; code?: unknown; status?: unknown; details?: unknown };
      message?: unknown;
    };
    const em = j.error?.message;
    if (typeof em === "string" && em.trim()) return em.trim();
    if (typeof j.message === "string" && j.message.trim()) return j.message.trim();
    if (j.error) {
      const bits: string[] = [];
      if (j.error.status != null) bits.push(`status: ${String(j.error.status)}`);
      if (j.error.code != null) bits.push(`code: ${String(j.error.code)}`);
      if (j.error.details != null) {
        let d =
          typeof j.error.details === "string"
            ? j.error.details
            : JSON.stringify(j.error.details);
        if (d.length > 800) d = `${d.slice(0, 800)}…`;
        bits.push(`details: ${d}`);
      }
      if (bits.length) return `Google Gemini API — ${bits.join(" | ")}`;
      return (
        "Google Gemini API — استجابة خطأ بدون تفاصيل نصية؛ غالباً النموذج غير متاح لهذا المفتاح أو الطلب مرفوض. " +
        "جرّب COPILOT_GEMINI_MODEL=gemini-2.0-flash في .env أو راجع قيود المشروع في Google AI Studio."
      );
    }
  } catch {
    const msgMatch = t.match(/"message"\s*:\s*"((?:\\.|[^"\\])*)"/);
    if (msgMatch?.[1]) return msgMatch[1].replace(/\\n/g, "\n");
    const sub = extractBalancedJsonObject(t);
    if (sub && sub.length > 1 && sub !== t) {
      return flattenGeminiSdkErrorMessage(sub);
    }
  }
  return raw;
}

function extractErrorMessage(e: unknown): string {
  if (e instanceof Error) {
    const m = e.message ?? "";
    if (m.trim().startsWith("{")) return flattenGeminiSdkErrorMessage(m);
    return m;
  }
  if (typeof e === "object" && e !== null && "message" in e) {
    return String((e as { message: unknown }).message);
  }
  return String(e);
}

/** يزيل أحرفاً غير مرئية قد تُنسخ مع المفتاح من المتصفح أو الملاحظات */
function normalizeApiKey(key: string): string {
  return key.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
}

/**
 * مفاتيح Groq تبدأ عادة بـ `gsk_` وتعمل على api.groq.com.
 * إرسالها إلى api.x.ai يعيد «Incorrect API key» — لذلك نوجّهها تلقائياً إلى Groq.
 */
function looksLikeGroqApiKey(key: string): boolean {
  return normalizeApiKey(key).toLowerCase().startsWith("gsk_");
}

/**
 * إن وُجد مفتاح قديم في DB أو قيمة خاطئة، لكن GROQ/XAI في البيئة فيه gsk_، نستخدم البيئة (بعد load-env).
 */
function resolveCopilotOpenAIKey(apiKey: string): string {
  refreshAiEnvFromDisk();
  const k = normalizeApiKey(apiKey);
  if (looksLikeGroqApiKey(k)) return k;
  const g = getGroqEnvKey();
  if (g && looksLikeGroqApiKey(g)) return g;
  const x = getXaiEnvKey();
  if (x && looksLikeGroqApiKey(x)) return x;
  return k;
}

function getGroqEnvKey(): string | undefined {
  const raw = process.env.GROQ_API_KEY?.trim();
  if (!raw) return undefined;
  return normalizeApiKey(raw);
}

function getGroqDefaultModel(): string {
  return process.env.GROQ_MODEL?.trim() || "llama-3.3-70b-versatile";
}

/**
 * ترجمة أخطاء Gemini الشائعة للعربية.
 * 429 / quota = تجاوز حصة Google — ليس بسبب برومبت سند.
 */
function humanizeGeminiFailure(rawMessage: string, model: string): string {
  const rawMessageFlat = rawMessage.trim().startsWith("{")
    ? flattenGeminiSdkErrorMessage(rawMessage)
    : rawMessage;
  const low = rawMessageFlat.toLowerCase();
  const looksQuota =
    /"code"\s*:\s*429/.test(rawMessageFlat) ||
    /"code":\s*429/.test(rawMessageFlat) ||
    low.includes("429") ||
    low.includes("quota") ||
    low.includes("resource_exhausted") ||
    low.includes("exceeded your current quota") ||
    low.includes("rate limit") ||
    low.includes("rate-limit");
  if (looksQuota) {
    return (
      "تجاوزت حصة Google Gemini أو حد الطلبات (429). المشكلة من حساب Google وليست من برومبت سند. " +
      "الحلول: انتظر دقيقة ثم أعد المحاولة؛ أو راجع الفوترة في Google AI Studio؛ " +
      "أو أضف في ملف .env المتغير XAI_API_KEY أو GROK_API_KEY (مساعد سند يستخدم Grok تلقائياً)؛ أو AI_INTEGRATIONS_DEEPSEEK_API_KEY / AI_INTEGRATIONS_ANTHROPIC_API_KEY؛ " +
      "أو من «إعدادات الذكاء → توجيه المهام» غيّر مهمة «المساعد سند» إلى xAI أو DeepSeek أو Claude مع مفتاح صالح."
    );
  }
  if (low.includes("api_key") || low.includes("api key not valid") || (low.includes("invalid") && low.includes("key"))) {
    return `مفتاح Google Gemini غير مقبول. راجع المفتاح في الإعدادات أو متغير البيئة AI_INTEGRATIONS_GEMINI_API_KEY. (${model})`;
  }
  const short = rawMessageFlat.length > 450 ? `${rawMessageFlat.slice(0, 450)}…` : rawMessageFlat;
  return `Gemini (${model}): ${short}`;
}

const DEFAULT_MODELS: Record<AITaskType, { provider: string; model: string }> = {
  classify: { provider: "gemini", model: "gemini-2.5-flash" },
  suggest_reply: { provider: "gemini", model: "gemini-2.5-flash" },
  summarize: { provider: "gemini", model: "gemini-2.5-flash" },
  sentiment: { provider: "gemini", model: "gemini-2.5-flash" },
  improve_text: { provider: "gemini", model: "gemini-2.5-flash" },
  translate: { provider: "gemini", model: "gemini-2.5-flash" },
  detect_duplicates: { provider: "gemini", model: "gemini-2.5-flash" },
  detect_escalation: { provider: "gemini", model: "gemini-2.5-flash" },
  copilot: { provider: "gemini", model: "gemini-2.0-flash" },
  image_analysis: { provider: "gemini", model: "gemini-2.5-flash" },
  auto_reply: { provider: "gemini", model: "gemini-2.5-flash" },
};

const COST_TIERS: Record<string, string> = {
  "gemini-2.5-flash": "رخيص",
  "gemini-2.5-pro": "متوسط",
  "gemini-3-flash-preview": "رخيص",
  "gemini-3-pro-preview": "مرتفع",
  "gemini-3.1-pro-preview": "مرتفع",
  "claude-haiku-4-5": "رخيص",
  "claude-sonnet-4-6": "متوسط",
  "claude-opus-4-6": "مرتفع",
  "deepseek-chat": "رخيص",
  "deepseek-reasoner": "متوسط",
  "grok-3-latest": "متوسط",
  "grok-2-latest": "رخيص",
  "llama-3.3-70b-versatile": "رخيص",
};

export function getCostTier(model: string): string {
  return COST_TIERS[model] || "متوسط";
}

export function getAvailableModels(): Array<{ provider: string; model: string; costTier: string; label: string }> {
  return [
    { provider: "gemini", model: "gemini-2.5-flash", costTier: "رخيص", label: "Gemini 2.5 Flash" },
    { provider: "gemini", model: "gemini-2.5-pro", costTier: "متوسط", label: "Gemini 2.5 Pro" },
    { provider: "gemini", model: "gemini-3-flash-preview", costTier: "رخيص", label: "Gemini 3 Flash" },
    { provider: "gemini", model: "gemini-3-pro-preview", costTier: "مرتفع", label: "Gemini 3 Pro" },
    { provider: "gemini", model: "gemini-3.1-pro-preview", costTier: "مرتفع", label: "Gemini 3.1 Pro" },
    { provider: "claude", model: "claude-haiku-4-5", costTier: "رخيص", label: "Claude Haiku 4.5" },
    { provider: "claude", model: "claude-sonnet-4-6", costTier: "متوسط", label: "Claude Sonnet 4.6" },
    { provider: "claude", model: "claude-opus-4-6", costTier: "مرتفع", label: "Claude Opus 4.6" },
    { provider: "deepseek", model: "deepseek-chat", costTier: "رخيص", label: "DeepSeek Chat" },
    { provider: "deepseek", model: "deepseek-reasoner", costTier: "متوسط", label: "DeepSeek Reasoner" },
    { provider: "xai", model: "grok-3-latest", costTier: "متوسط", label: "Grok 3 Latest (xAI)" },
    { provider: "xai", model: "grok-2-latest", costTier: "رخيص", label: "Grok 2 Latest (xAI)" },
  ];
}

/** مفتاح xAI (Grok): XAI_API_KEY أو GROK_API_KEY فقط — مفتاح Groq يُجلب عبر getGroqEnvKey داخل pickXaiApiKey */
function getXaiEnvKey(): string | undefined {
  const raw = process.env.XAI_API_KEY?.trim() || process.env.GROK_API_KEY?.trim();
  if (!raw) return undefined;
  return normalizeApiKey(raw);
}

/** الافتراضي حسب وثائق xAI؛ للتجربة الأخف استخدم XAI_MODEL=grok-2-latest إن كان ظاهراً في حسابك */
function getXaiDefaultModel(): string {
  return process.env.XAI_MODEL?.trim() || "grok-3-latest";
}

async function pickXaiApiKey(companyId: number, override?: string): Promise<string | null> {
  refreshAiEnvFromDisk();
  const o = override?.trim();
  if (o) return normalizeApiKey(o);
  /** كالنسخة الأولى: مفتاح xAI (console.x.ai) عبر XAI_API_KEY أو GROK_API_KEY، ثم Groq الصريح، ثم DB */
  const env = getXaiEnvKey();
  if (env) return env;
  const groq = getGroqEnvKey();
  if (groq) return groq;
  const db = await getProviderApiKey(companyId, "xai");
  if (!db) return null;
  const dbt = normalizeApiKey(db);
  /** مفتاح قديم في DB ليس gsk_ يُرسل إلى x.ai ويفشل — لا نستخدمه إن وُجد gsk في .env بعد التحديث */
  if (!looksLikeGroqApiKey(dbt)) {
    const g = getGroqEnvKey();
    if (g && looksLikeGroqApiKey(g)) return g;
    const x = getXaiEnvKey();
    if (x && looksLikeGroqApiKey(x)) return x;
  }
  return dbt;
}

export async function getTaskConfig(companyId: number, taskType: AITaskType): Promise<TaskConfig> {
  const [config] = await db
    .select()
    .from(aiTaskConfigs)
    .where(and(eq(aiTaskConfigs.company_id, companyId), eq(aiTaskConfigs.task_type, taskType)));

  /**
   * مساعد سند: الافتراضي **Gemini** (ملف الشركة + سياسة العلامة من نفس المسار).
   * **Claude** عند COPILOT_USE_CLAUDE=1 أو COPILOT_PROVIDER=claude مع `AI_INTEGRATIONS_ANTHROPIC_API_KEY` أو مفتاح في الإعدادات.
   * Groq/xAI عند COPILOT_USE_GROK=1 أو SANAD_USE_GROK=1 مع وجود مفتاح (يُقيَّد قبل Claude إن وُجد).
   * توجيه المهام من «إعدادات الذكاء» (جدول ai_task_configs) يطغى عند وجود صف (بعد فحص Grok ثم Claude).
   */
  if (taskType === "copilot") {
    refreshAiEnvFromDisk();
    const preferGrok =
      process.env.COPILOT_USE_GROK?.trim() === "1" || process.env.SANAD_USE_GROK?.trim() === "1";

    if (preferGrok) {
      const envKey = getXaiEnvKey();
      const groqEnv = getGroqEnvKey();
      const dbKey = envKey || groqEnv ? null : await getProviderApiKey(companyId, "xai");
      if (envKey || groqEnv || (dbKey && dbKey.trim())) {
        const useGroq =
          !!groqEnv ||
          (!!envKey && looksLikeGroqApiKey(envKey)) ||
          (!!dbKey && looksLikeGroqApiKey(dbKey));
        return {
          provider: "xai",
          model: useGroq ? getGroqDefaultModel() : getXaiDefaultModel(),
          isEnabled: config?.is_enabled ?? true,
        };
      }
    }

    /** مساعد سند عبر Claude (Anthropic) — يفعّل بـ COPILOT_USE_CLAUDE=1 أو COPILOT_PROVIDER=claude مع مفتاح في .env أو الإعدادات */
    const preferClaude =
      process.env.COPILOT_PROVIDER?.trim().toLowerCase() === "claude" ||
      process.env.COPILOT_USE_CLAUDE?.trim() === "1" ||
      process.env.SANAD_USE_CLAUDE?.trim() === "1";

    if (preferClaude) {
      refreshAiEnvFromDisk();
      const envClaude = getAnthropicEnvKey();
      const dbClaude = (await getProviderApiKeyAllowDisabled(companyId, "claude"))?.trim();
      if (envClaude || dbClaude) {
        const model = process.env.COPILOT_CLAUDE_MODEL?.trim() || "claude-haiku-4-5";
        return { provider: "claude", model, isEnabled: config?.is_enabled ?? true };
      }
    }

    if (config) {
      /** صفوف قديمة كانت تُضبط على xai بينما المستخدم يعتمد على Gemini — نستخدم Gemini ما لم يُفعّل Grok صراحة */
      if (!preferGrok && config.provider === "xai") {
        const gemModel =
          process.env.COPILOT_GEMINI_MODEL?.trim() ||
          (config.model?.startsWith("gemini") ? config.model : "gemini-2.0-flash");
        return { provider: "gemini", model: gemModel, isEnabled: config.is_enabled };
      }
      return { provider: config.provider, model: config.model, isEnabled: config.is_enabled };
    }

    return {
      provider: "gemini",
      model: process.env.COPILOT_GEMINI_MODEL?.trim() || "gemini-2.0-flash",
      isEnabled: true,
    };
  }

  if (config) {
    return { provider: config.provider, model: config.model, isEnabled: config.is_enabled };
  }

  const defaults = DEFAULT_MODELS[taskType];
  return { provider: defaults.provider, model: defaults.model, isEnabled: true };
}

async function getProviderApiKey(companyId: number, provider: string): Promise<string | null> {
  const [config] = await db
    .select()
    .from(aiProviderConfigs)
    .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, provider)));

  if (!config?.api_key_encrypted) return null;
  // Gemini لا يُعطَّل من الواجهة؛ لو وُجد مفتاح محفوظ نستخدمه حتى لو كانت الحالة قديمة.
  if (provider !== "gemini" && !config.is_enabled) return null;

  try {
    return decryptApiKey(config.api_key_encrypted);
  } catch {
    return config.api_key_encrypted;
  }
}

/** مفتاح المزود حتى لو كان «معطلاً» في الواجهة — للاحتياطي عند نفاد حصة Gemini */
async function getProviderApiKeyAllowDisabled(companyId: number, provider: string): Promise<string | null> {
  const [config] = await db
    .select()
    .from(aiProviderConfigs)
    .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, provider)));

  if (!config?.api_key_encrypted) return null;
  try {
    return decryptApiKey(config.api_key_encrypted);
  } catch {
    return config.api_key_encrypted;
  }
}

/** خطأ خام من API قبل humanize — لإعادة المحاولة بنموذج آخر */
function isRawGeminiQuotaError(rawMessage: string): boolean {
  const low = rawMessage.toLowerCase();
  return (
    /"code"\s*:\s*429/.test(rawMessage) ||
    /"code":\s*429/.test(rawMessage) ||
    low.includes("429") ||
    low.includes("quota") ||
    low.includes("resource_exhausted") ||
    low.includes("exceeded your current quota") ||
    low.includes("rate limit") ||
    low.includes("rate-limit")
  );
}

/** مفتاح مرفوض — لا فائدة من تجربة نماذج أخرى بنفس المفتاح */
function isGeminiAuthHardFailure(raw: string): boolean {
  const low = raw.toLowerCase();
  if (low.includes("api key not valid")) return true;
  if (low.includes("invalid api key")) return true;
  if (low.includes("api_key_invalid")) return true;
  return false;
}

/**
 * حصة / نموذج غير متاح للمشروع / 404 — يُجرّب النموذج التالي (كان الكود يعيد المحاولة فقط عند 429 فيُفشل 2.5-flash دون التبديل لـ 2.0-flash).
 */
function shouldRetryGeminiWithNextModel(raw: string): boolean {
  if (isRawGeminiQuotaError(raw)) return true;
  if (isGeminiAuthHardFailure(raw)) return false;
  const low = raw.toLowerCase();
  if (low.includes("not found") && (low.includes("model") || low.includes("models/"))) return true;
  if (low.includes("is not found") && low.includes("model")) return true;
  if (low.includes("does not exist") && low.includes("model")) return true;
  if (low.includes("404")) return true;
  if (low.includes("not_found")) return true;
  if (low.includes("invalid") && low.includes("model")) return true;
  if (low.includes("unsupported") && low.includes("model")) return true;
  if (low.includes("list of available models")) return true;
  if (low.includes("publisher model")) return true;
  return false;
}

/** يقلّل إرسال نص تشفير gcm:... أو فك تشفير خاطئ (JWT_SECRET تغيّر) كمفتاح API. */
function looksLikeGoogleApiKey(k: string | undefined | null): boolean {
  if (!k?.trim()) return false;
  const t = k.trim();
  return t.startsWith("AIza") && t.length >= 35 && t.length <= 256;
}

/**
 * اختيار مفتاح Gemini: من الطلب → ثم .env إذا بدا صالحاً → ثم DB إذا بدا صالحاً → ثم env/db كما هما.
 * يسبق المفتاح الصالح في .env أي قيمة قديمة/تالفة في DB (كانت تسبب API_KEY_INVALID رغم مفتاح صحيح في .env).
 */
async function pickGeminiApiKey(companyId: number, bodyKey?: string): Promise<string | null> {
  const b = bodyKey?.trim();
  if (b) return b;

  const env = process.env.AI_INTEGRATIONS_GEMINI_API_KEY?.trim();
  const db = (await getProviderApiKey(companyId, "gemini"))?.trim();

  if (looksLikeGoogleApiKey(env)) return env!;
  if (looksLikeGoogleApiKey(db)) return db!;
  if (env) return env;
  if (db) return db;
  return null;
}

async function resolveGeminiApiKey(companyId: number): Promise<string> {
  refreshAiEnvFromDisk();
  const k = await pickGeminiApiKey(companyId, undefined);
  if (k) return k;
  if (process.env.NODE_ENV !== "production") {
    return "dev-placeholder-not-for-production";
  }
  throw new Error(
    "لم يتم تكوين مفتاح Google Gemini. أضف AI_INTEGRATIONS_GEMINI_API_KEY على السيرفر أو احفظ مفتاحاً من إعدادات الذكاء الاصطناعي.",
  );
}

function getAnthropicEnvKey(): string | undefined {
  const raw = process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY?.trim();
  if (!raw) return undefined;
  return normalizeApiKey(raw);
}

/**
 * مفتاح Claude: من .env ثم قاعدة البيانات (حتى لو كان المزود «معطلاً» في الواجهة عند وجود مفتاح في البيئة).
 */
export async function pickClaudeApiKey(companyId: number): Promise<string | null> {
  refreshAiEnvFromDisk();
  const env = getAnthropicEnvKey();
  if (env) return env;
  const db = (await getProviderApiKeyAllowDisabled(companyId, "claude"))?.trim();
  return db || null;
}

async function isProviderEnabled(companyId: number, provider: string): Promise<boolean> {
  if (provider === "gemini") return true;
  if (provider === "claude") {
    if (getAnthropicEnvKey()) return true;
    const [cfg] = await db
      .select({ is_enabled: aiProviderConfigs.is_enabled })
      .from(aiProviderConfigs)
      .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, "claude")));
    return (cfg?.is_enabled ?? false) && !!(await getProviderApiKey(companyId, "claude"));
  }
  if (provider === "xai") {
    if (getXaiEnvKey() || getGroqEnvKey()) return true;
    const [config] = await db
      .select({ is_enabled: aiProviderConfigs.is_enabled })
      .from(aiProviderConfigs)
      .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, "xai")));
    return (config?.is_enabled ?? false) && !!(await getProviderApiKey(companyId, "xai"));
  }

  const [config] = await db
    .select({ is_enabled: aiProviderConfigs.is_enabled })
    .from(aiProviderConfigs)
    .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, provider)));

  return config?.is_enabled ?? false;
}

async function callGemini(
  companyId: number,
  prompt: string,
  systemPrompt: string | undefined,
  model: string,
  jsonMode: boolean,
): Promise<AIResponse> {
  const gemini = createGeminiClient(await resolveGeminiApiKey(companyId));
  const contents = [];

  if (systemPrompt) {
    contents.push({ role: "user" as const, parts: [{ text: systemPrompt }] });
    contents.push({ role: "model" as const, parts: [{ text: "فهمت. سأتبع هذه التعليمات." }] });
  }

  contents.push({ role: "user" as const, parts: [{ text: prompt }] });

  const config: Record<string, unknown> = { maxOutputTokens: 8192 };
  if (jsonMode) {
    config.responseMimeType = "application/json";
  }

  console.log("[callGemini] model:", model, "jsonMode:", jsonMode, "contentsLen:", contents.length);

  let response: Awaited<ReturnType<typeof gemini.models.generateContent>>;
  try {
    response = await gemini.models.generateContent({
      model,
      contents,
      config,
    });
  } catch (e: unknown) {
    throw new Error(humanizeGeminiFailure(extractErrorMessage(e), model));
  }

  const text = response.text ?? "";
  const usageMetadata = response.usageMetadata;

  return {
    text,
    provider: "gemini",
    model,
    inputTokens: usageMetadata?.promptTokenCount ?? 0,
    outputTokens: usageMetadata?.candidatesTokenCount ?? 0,
  };
}

async function callClaude(prompt: string, systemPrompt: string | undefined, model: string, apiKey: string, jsonMode: boolean): Promise<AIResponse> {
  const messages: Array<{ role: string; content: string }> = [];
  messages.push({ role: "user", content: prompt });

  const body: Record<string, unknown> = {
    model,
    messages,
    max_tokens: 8192,
  };
  if (systemPrompt) {
    body.system = systemPrompt;
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    let hint = errBody.slice(0, 400);
    try {
      const j = JSON.parse(errBody) as { error?: { message?: string } };
      if (j.error?.message) hint = j.error.message;
    } catch {
      /* */
    }
    throw new Error(`Claude (${model}): ${response.status}${hint ? ` — ${hint}` : ""}`);
  }

  const data = (await response.json()) as ClaudeResponse;
  const text = data.content?.[0]?.text ?? "";

  return {
    text,
    provider: "claude",
    model,
    inputTokens: data.usage?.input_tokens ?? 0,
    outputTokens: data.usage?.output_tokens ?? 0,
  };
}

async function callDeepSeek(prompt: string, systemPrompt: string | undefined, model: string, apiKey: string, jsonMode: boolean): Promise<AIResponse> {
  const messages: Array<{ role: string; content: string }> = [];
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  messages.push({ role: "user", content: prompt });

  const body: Record<string, unknown> = { model, messages };
  if (jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`DeepSeek API error: ${response.status}`);
  }

  const data = (await response.json()) as DeepSeekResponse;
  const text = data.choices?.[0]?.message?.content ?? "";

  return {
    text,
    provider: "deepseek",
    model,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
  };
}

async function callXai(prompt: string, systemPrompt: string | undefined, model: string, apiKey: string, jsonMode: boolean): Promise<AIResponse> {
  const resolved = resolveCopilotOpenAIKey(apiKey);
  const useGroq = looksLikeGroqApiKey(resolved);
  const baseUrl = useGroq ? "https://api.groq.com/openai/v1" : "https://api.x.ai/v1";
  const modelToUse = useGroq ? getGroqDefaultModel() : model;
  const label = useGroq ? "Groq" : "Grok (xAI)";

  const messages: Array<{ role: string; content: string }> = [];
  if (systemPrompt) {
    messages.push({ role: "system", content: systemPrompt });
  }
  messages.push({ role: "user", content: prompt });

  const body: Record<string, unknown> = { model: modelToUse, messages, max_tokens: 8192 };
  if (jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${resolved}`,
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(humanizeOpenAICompatibleHttpError(label, response.status, errBody));
  }

  const data = (await response.json()) as DeepSeekResponse;
  const text = data.choices?.[0]?.message?.content ?? "";

  return {
    text,
    provider: useGroq ? "groq" : "xai",
    model: modelToUse,
    inputTokens: data.usage?.prompt_tokens ?? 0,
    outputTokens: data.usage?.completion_tokens ?? 0,
  };
}

async function logUsage(req: AIRequest, resp: AIResponse) {
  try {
    await db.insert(aiUsageLogs).values({
      company_id: req.companyId,
      provider: resp.provider,
      model: resp.model,
      task_type: req.taskType,
      input_tokens: resp.inputTokens ?? 0,
      output_tokens: resp.outputTokens ?? 0,
      user_id: req.userId,
      ticket_id: req.ticketId,
    });
  } catch (e) {
    console.error("Failed to log AI usage:", e);
  }
}

export async function routeAIRequest(req: AIRequest): Promise<AIResponse> {
  const config = await getTaskConfig(req.companyId, req.taskType);

  if (!config.isEnabled) {
    throw new Error("هذه الميزة معطلة حالياً");
  }

  const providerEnabled = await isProviderEnabled(req.companyId, config.provider);
  if (!providerEnabled) {
    throw new Error(`مزود ${config.provider} معطل. يرجى تفعيله من الإعدادات أو تغيير النموذج.`);
  }

  let response: AIResponse;

  if (config.provider === "gemini") {
    response = await callGemini(req.companyId, req.prompt, req.systemPrompt, config.model, req.jsonMode ?? false);
  } else if (config.provider === "deepseek") {
    const apiKey = await getProviderApiKey(req.companyId, "deepseek");
    if (!apiKey) {
      throw new Error("مفتاح DeepSeek API غير مكوّن. يرجى إدخاله من الإعدادات.");
    }
    response = await callDeepSeek(req.prompt, req.systemPrompt, config.model, apiKey, req.jsonMode ?? false);
  } else if (config.provider === "claude") {
    const apiKey = await pickClaudeApiKey(req.companyId);
    if (!apiKey) {
      throw new Error(
        "مفتاح Claude API غير مكوّن. أضف AI_INTEGRATIONS_ANTHROPIC_API_KEY في .env أو احفظ المفتاح من إعدادات الذكاء.",
      );
    }
    response = await callClaude(req.prompt, req.systemPrompt, config.model, apiKey, req.jsonMode ?? false);
  } else if (config.provider === "xai") {
    refreshAiEnvFromDisk();
    let apiKey = await pickXaiApiKey(req.companyId);
    if (!apiKey) {
      apiKey = extractGroqGskFromEnvFiles();
    }
    if (!apiKey) {
      throw new Error(
        "مفتاح xAI (Grok) أو Groq غير مكوّن. أضف XAI_API_KEY أو GROQ_API_KEY أو GROK_API_KEY في .env أو احفظ المفتاح من الإعدادات.",
      );
    }
    response = await callXai(req.prompt, req.systemPrompt, config.model, apiKey, req.jsonMode ?? false);
  } else {
    response = await callGemini(req.companyId, req.prompt, req.systemPrompt, "gemini-2.5-flash", req.jsonMode ?? false);
  }

  await logUsage(req, response);
  return response;
}

async function streamGemini(
  req: AIRequest,
  config: TaskConfig,
  onChunk: (text: string) => void,
): Promise<AIResponse> {
  const gemini = createGeminiClient(await resolveGeminiApiKey(req.companyId));
  const contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }> = [];
  if (req.systemPrompt) {
    contents.push({ role: "user" as const, parts: [{ text: req.systemPrompt }] });
    contents.push({ role: "model" as const, parts: [{ text: "فهمت. سأتبع هذه التعليمات." }] });
  }
  contents.push({ role: "user" as const, parts: [{ text: req.prompt }] });

  const modelsToTry = [...new Set([config.model, "gemini-2.0-flash", "gemini-2.5-flash", "gemini-1.5-flash"])];

  for (let i = 0; i < modelsToTry.length; i++) {
    const model = modelsToTry[i];
    let fullText = "";
    try {
      const stream = await gemini.models.generateContentStream({
        model,
        contents,
        config: { maxOutputTokens: 8192 },
      });

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          fullText += text;
          onChunk(text);
        }
      }
      if (model !== config.model) {
        console.warn(`[streamGemini] used fallback model ${model} (primary ${config.model} had issue)`);
      }
      return { text: fullText, provider: "gemini", model };
    } catch (e: unknown) {
      const raw = extractErrorMessage(e);
      if (isGeminiAuthHardFailure(raw)) {
        throw new Error(humanizeGeminiFailure(raw, model));
      }
      if (shouldRetryGeminiWithNextModel(raw) && i < modelsToTry.length - 1) {
        console.warn(`[streamGemini] model ${model} failed, trying next`, raw.slice(0, 220));
        continue;
      }
      throw new Error(humanizeGeminiFailure(raw, model));
    }
  }
  throw new Error("streamGemini: exhausted models");
}

function createSSELineParser(processLine: (line: string) => void): (chunk: string) => void {
  let buffer = "";
  return (chunk: string) => {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed) processLine(trimmed);
    }
  };
}

async function readSSEStream(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  processLine: (line: string) => void,
): Promise<void> {
  const decoder = new TextDecoder();
  const parseLine = createSSELineParser(processLine);

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    parseLine(decoder.decode(value, { stream: true }));
  }
}

function humanizeOpenAICompatibleHttpError(providerLabel: string, status: number, body: string): string {
  const low = body.toLowerCase();
  const looksBadKey =
    status === 401 ||
    status === 403 ||
    (status === 400 && (low.includes("incorrect api key") || low.includes("invalid api key"))) ||
    (low.includes("invalid") && low.includes("key")) ||
    low.includes("incorrect api key");
  if (looksBadKey) {
    const isGroq = providerLabel.includes("Groq");
    return (
      `${providerLabel}: المفتاح مرفوض من الخادم (منتهٍ أو غير صالح). ` +
      (isGroq
        ? `أنشئ مفتاحاً من https://console.groq.com ثم ضعه في .env كـ GROQ_API_KEY=… (أو ضع مفتاح gsk_ في XAI_API_KEY إن أردت) وأعد تشغيل الـ API.`
        : `أنشئ مفتاحاً من https://console.x.ai ثم ضعه في .env كـ XAI_API_KEY=… وأعد تشغيل الـ API. ` +
          `راجع المتغير في .env أو مفتاح البطاقة في إعدادات الذكاء؛ إن كان المفتاح gsk_ استخدم GROQ_API_KEY أو احذف المفتاح القديم من البطاقة.`)
    );
  }
  if (status === 429 || low.includes("rate limit") || low.includes("too many requests")) {
    return `${providerLabel}: تم تجاوز حد الطلبات. انتظر قليلاً ثم أعد المحاولة.`;
  }
  if (status === 404 || (low.includes("model") && (low.includes("not found") || low.includes("invalid")))) {
    if (providerLabel.includes("Groq")) {
      return `${providerLabel}: النموذج غير متاح. جرّب في .env: GROQ_MODEL=llama-3.3-70b-versatile أو نموذجاً مذكوراً في وثائق Groq.`;
    }
    return `${providerLabel}: النموذج غير متاح لهذا المفتاح. جرّب في .env: XAI_MODEL=grok-2-latest أو grok-3-latest حسب لوحة xAI.`;
  }
  const short = body.length > 280 ? `${body.slice(0, 280)}…` : body;
  return `${providerLabel}: خطأ ${status}${short ? ` — ${short}` : ""}`;
}

async function streamOpenAICompatible(
  req: AIRequest,
  config: TaskConfig,
  apiKey: string,
  baseUrl: string,
  onChunk: (text: string) => void,
): Promise<AIResponse> {
  const messages: Array<{ role: string; content: string }> = [];
  if (req.systemPrompt) {
    messages.push({ role: "system", content: req.systemPrompt });
  }
  messages.push({ role: "user", content: req.prompt });

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: config.model, messages, stream: true, max_tokens: 8192 }),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    const label =
      config.provider === "xai" ? "Grok (xAI)" : config.provider === "groq" ? "Groq" : config.provider;
    throw new Error(humanizeOpenAICompatibleHttpError(label, response.status, errBody));
  }

  let fullText = "";
  const reader = response.body?.getReader();
  if (!reader) {
    return { text: "", provider: config.provider, model: config.model };
  }

  await readSSEStream(reader, (line) => {
    if (line.startsWith("data: ") && line !== "data: [DONE]") {
      try {
        const parsed = JSON.parse(line.slice(6)) as { choices?: Array<{ delta?: { content?: string } }> };
        const content = parsed.choices?.[0]?.delta?.content;
        if (content) {
          fullText += content;
          onChunk(content);
        }
      } catch {
        /* incomplete JSON */
      }
    }
  });

  return { text: fullText, provider: config.provider, model: config.model };
}

async function streamClaude(
  req: AIRequest,
  config: TaskConfig,
  apiKey: string,
  onChunk: (text: string) => void,
): Promise<AIResponse> {
  const messages: Array<{ role: string; content: string }> = [];
  messages.push({ role: "user", content: req.prompt });

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    max_tokens: 8192,
    stream: true,
  };
  if (req.systemPrompt) {
    body.system = req.systemPrompt;
  }

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    let hint = errBody.slice(0, 400);
    try {
      const j = JSON.parse(errBody) as { error?: { message?: string } };
      if (j.error?.message) hint = j.error.message;
    } catch {
      /* نص خام */
    }
    throw new Error(`Claude (${config.model}): ${response.status}${hint ? ` — ${hint}` : ""}`);
  }

  let fullText = "";
  const reader = response.body?.getReader();
  if (!reader) {
    return { text: "", provider: "claude", model: config.model };
  }

  await readSSEStream(reader, (line) => {
    if (line.startsWith("data: ")) {
      try {
        const parsed = JSON.parse(line.slice(6)) as { type?: string; delta?: { text?: string } };
        if (parsed.type === "content_block_delta" && parsed.delta?.text) {
          fullText += parsed.delta.text;
          onChunk(parsed.delta.text);
        }
      } catch { /* incomplete JSON, handled by buffering */ }
    }
  });

  return { text: fullText, provider: "claude", model: config.model };
}

/** رفض مفتاح Grok من xAI — نستخدم احتياطي Gemini لمساعد سند حتى لا يتوقف الحوار */
function isLikelyXaiAuthFailure(message: string): boolean {
  const low = message.toLowerCase();
  if (low.includes("incorrect api key")) return true;
  if (low.includes("invalid api key")) return true;
  if (low.includes("unauthorized")) return true;
  if (message.includes("المفتاح مرفوض")) return true;
  if (message.includes("منتهٍ") && message.includes("Grok")) return true;
  if (message.includes("console.x.ai")) return true;
  return false;
}

/** يُستخدم لإعادة المحاولة عند نفاد حصة Gemini في مساعد سند */
function isLikelyGeminiQuotaFailure(message: string): boolean {
  const low = message.toLowerCase();
  if (
    low.includes("429") ||
    low.includes("quota") ||
    low.includes("resource_exhausted") ||
    low.includes("rate limit") ||
    low.includes("exceeded your current quota")
  ) {
    return true;
  }
  if (message.includes("تجاوزت حصة") || message.includes("حد الطلبات")) {
    return true;
  }
  return false;
}

/** فشل مفتاح/إعداد Gemini — نفس سلسلة الاحتياطي (Groq/xAI) كحصة */
function isLikelyGeminiKeyOrConfigFailure(message: string): boolean {
  if (message.includes("مفتاح Google Gemini غير مقبول")) return true;
  if (message.includes("لم يتم تكوين مفتاح Google Gemini")) return true;
  if (message.includes("dev-placeholder-not-for-production")) return true;
  const low = message.toLowerCase();
  if (low.includes("api_key_invalid")) return true;
  if (low.includes("api key not valid")) return true;
  if (low.includes("permission_denied") && low.includes("generativelanguage")) return true;
  if (message.includes("Gemini (") && (low.includes("invalid") || low.includes("not found"))) return true;
  return false;
}

async function dispatchStreamAI(
  req: AIRequest,
  cfg: TaskConfig,
  onChunk: (text: string) => void,
  opts?: { apiKeyOverride?: string },
): Promise<AIResponse> {
  if (cfg.provider === "gemini") {
    return await streamGemini(req, cfg, onChunk);
  }
  if (cfg.provider === "deepseek") {
    const apiKey =
      opts?.apiKeyOverride?.trim() || (await getProviderApiKey(req.companyId, "deepseek"));
    if (!apiKey) throw new Error("مفتاح DeepSeek API غير مكوّن.");
    return await streamOpenAICompatible(req, cfg, apiKey, "https://api.deepseek.com", onChunk);
  }
  if (cfg.provider === "claude") {
    const apiKey = opts?.apiKeyOverride?.trim() || (await pickClaudeApiKey(req.companyId));
    if (!apiKey) {
      throw new Error(
        "مفتاح Claude API غير مكوّن. أضف AI_INTEGRATIONS_ANTHROPIC_API_KEY في .env أو من إعدادات الذكاء.",
      );
    }
    return await streamClaude(req, cfg, apiKey, onChunk);
  }
  if (cfg.provider === "xai") {
    refreshAiEnvFromDisk();
    let picked = await pickXaiApiKey(req.companyId, opts?.apiKeyOverride);
    if (!picked) {
      const gskFromFile = extractGroqGskFromEnvFiles();
      if (gskFromFile) {
        process.env.GROQ_API_KEY = gskFromFile;
        picked = gskFromFile;
      }
    }
    if (!picked) throw new Error("مفتاح xAI (Grok) غير مكوّن.");
    const apiKey = resolveCopilotOpenAIKey(picked);
    if (looksLikeGroqApiKey(apiKey)) {
      const groqCfg: TaskConfig = { ...cfg, provider: "groq", model: getGroqDefaultModel() };
      return await streamOpenAICompatible(req, groqCfg, apiKey, "https://api.groq.com/openai/v1", onChunk);
    }
    return await streamOpenAICompatible(req, cfg, apiKey, "https://api.x.ai/v1", onChunk);
  }
  return await streamGemini(req, { ...cfg, provider: "gemini", model: "gemini-2.0-flash" }, onChunk);
}

export async function streamAIRequest(
  req: AIRequest,
  onChunk: (text: string) => void,
  onDone: (fullText: string, response: AIResponse) => void,
) {
  const config = await getTaskConfig(req.companyId, req.taskType);

  if (!config.isEnabled) {
    throw new Error("هذه الميزة معطلة حالياً");
  }

  const providerEnabled = await isProviderEnabled(req.companyId, config.provider);
  if (!providerEnabled) {
    throw new Error(`مزود ${config.provider} معطل.`);
  }

  let response: AIResponse;

  try {
    response = await dispatchStreamAI(req, config, onChunk);
  } catch (first: unknown) {
    const msg = extractErrorMessage(first);

    /** Grok رفض المفتاح — كان الكود يرمي الخطأ هنا ولا يُكمل؛ نُكمل بـ Gemini مع تنبيه */
    if (req.taskType === "copilot" && config.provider === "xai" && isLikelyXaiAuthFailure(msg)) {
      console.warn("[ai-router] copilot: xAI/Groq rejected key — temporary Gemini fallback");
      let prefixSent = false;
      const keyTried = await pickXaiApiKey(req.companyId);
      const groqKeyHint = keyTried && looksLikeGroqApiKey(keyTried);
      const authHint = groqKeyHint
        ? "⚠️ مفتاح Groq مرفوض. تحقق من https://console.groq.com ومن صلاحية المفتاح في `.env` (GROQ_API_KEY أو gsk_ في XAI_API_KEY).\nالرد التالي مؤقتاً عبر Gemini:\n\n"
        : "⚠️ مفتاح Grok غير مقبول من xAI. أنشئ مفتاحاً من https://console.x.ai وأعد لصقه في `.env` كـ XAI_API_KEY ثم أعد تشغيل الـ API.\nالرد التالي مؤقتاً عبر Gemini:\n\n";
      response = await dispatchStreamAI(
        req,
        { provider: "gemini", model: "gemini-2.0-flash", isEnabled: true },
        (chunk) => {
          if (!prefixSent) {
            prefixSent = true;
            onChunk(authHint);
          }
          onChunk(chunk);
        },
      );
    } else {
      const tryGeminiToOpenAICompatible =
        req.taskType === "copilot" &&
        config.provider === "gemini" &&
        (isLikelyGeminiQuotaFailure(msg) || isLikelyGeminiKeyOrConfigFailure(msg));

      if (!tryGeminiToOpenAICompatible) {
        throw first instanceof Error ? first : new Error(msg);
      }

      const xaiKey =
        getXaiEnvKey() ||
        getGroqEnvKey() ||
        (await getProviderApiKeyAllowDisabled(req.companyId, "xai"))?.trim();
      const dsKey =
        (await getProviderApiKeyAllowDisabled(req.companyId, "deepseek"))?.trim() ||
        process.env.AI_INTEGRATIONS_DEEPSEEK_API_KEY?.trim();
      const cKey = (await pickClaudeApiKey(req.companyId))?.trim();

      if (xaiKey) {
        console.warn(
          isLikelyGeminiKeyOrConfigFailure(msg) && !isLikelyGeminiQuotaFailure(msg)
            ? "[ai-router] copilot: Gemini key/config — using Groq/xAI fallback"
            : "[ai-router] copilot: Gemini quota/rate — using xAI (Grok) fallback",
        );
        response = await dispatchStreamAI(
          req,
          { provider: "xai", model: getXaiDefaultModel(), isEnabled: true },
          onChunk,
          { apiKeyOverride: xaiKey },
        );
      } else if (dsKey) {
        console.warn("[ai-router] copilot: Gemini quota/error — using DeepSeek fallback");
        response = await dispatchStreamAI(
          req,
          { provider: "deepseek", model: "deepseek-chat", isEnabled: true },
          onChunk,
          { apiKeyOverride: dsKey },
        );
      } else if (cKey) {
        console.warn("[ai-router] copilot: Gemini quota/error — using Claude fallback");
        response = await dispatchStreamAI(
          req,
          { provider: "claude", model: "claude-haiku-4-5", isEnabled: true },
          onChunk,
          { apiKeyOverride: cKey },
        );
      } else {
        throw first instanceof Error ? first : new Error(msg);
      }
    }
  }

  await logUsage(req, response);
  onDone(response.text, response);
}

export async function testProviderConnection(
  provider: string,
  apiKey: string | undefined,
  companyId: number,
): Promise<{ success: boolean; message: string }> {
  try {
    if (provider === "gemini") {
      const key = await pickGeminiApiKey(companyId, apiKey);
      if (!key || key === "dev-placeholder-not-for-production") {
        return {
          success: false,
          message:
            "لم يُضف مفتاح Gemini صالح. أنشئ مفتاحاً من Google AI Studio (https://aistudio.google.com/apikey) ثم ضعه في ملف `.env` على السيرفر كـ AI_INTEGRATIONS_GEMINI_API_KEY أو احفظه من «إضافة مفتاح» ثم اضغط اختبار.",
        };
      }
      const client = createGeminiClient(key);
      // نموذج اختبار مستقر ومتوفر لمعظم المفاتيح (تجنّب رفض يبدو كمفتاح بسبب نموذج 2.5 غير متاح للمشروع بعد)
      const response = await client.models.generateContent({
        model: "gemini-2.0-flash",
        contents: [{ role: "user", parts: [{ text: "Say 'OK' in one word." }] }],
        config: { maxOutputTokens: 10 },
      });
      return { success: true, message: `الاتصال ناجح: ${response.text}` };
    }

    const deepseekKey = apiKey?.trim() || (await getProviderApiKey(companyId, "deepseek")) || undefined;
    if (provider === "deepseek" && deepseekKey) {
      const response = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${deepseekKey}`,
        },
        body: JSON.stringify({
          model: "deepseek-chat",
          messages: [{ role: "user", content: "Say 'OK' in one word." }],
          max_tokens: 10,
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { success: true, message: "الاتصال ناجح" };
    }

    refreshAiEnvFromDisk();
    const rawTest = apiKey?.trim();
    let xaiKey = rawTest ? normalizeApiKey(rawTest) : (await pickXaiApiKey(companyId)) || undefined;
    if (!xaiKey) {
      xaiKey = extractGroqGskFromEnvFiles() ?? undefined;
    }
    if (provider === "xai" && xaiKey) {
      const useGroq = looksLikeGroqApiKey(xaiKey);
      const url = useGroq ? "https://api.groq.com/openai/v1/chat/completions" : "https://api.x.ai/v1/chat/completions";
      const model = useGroq ? getGroqDefaultModel() : getXaiDefaultModel();
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${xaiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Say 'OK' in one word." }],
          max_tokens: 10,
        }),
      });
      if (!response.ok) {
        const errBody = await response.text().catch(() => "");
        let hint = errBody.slice(0, 220);
        try {
          const j = JSON.parse(errBody) as { error?: { message?: string } };
          if (j.error?.message) hint = j.error.message;
        } catch {
          /* raw text */
        }
        throw new Error(`HTTP ${response.status}${hint ? ` — ${hint}` : ""}`);
      }
      return {
        success: true,
        message: useGroq ? `الاتصال ناجح (Groq / ${model})` : "الاتصال ناجح (xAI Grok)",
      };
    }

    const claudeKey = apiKey?.trim() || (await pickClaudeApiKey(companyId)) || undefined;
    if (provider === "claude" && claudeKey) {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": claudeKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5",
          messages: [{ role: "user", content: "Say 'OK' in one word." }],
          max_tokens: 10,
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { success: true, message: "الاتصال ناجح (Claude / Anthropic)" };
    }

    if (provider === "claude") {
      return {
        success: false,
        message:
          "لم يُعثر على مفتاح Claude. أضف `AI_INTEGRATIONS_ANTHROPIC_API_KEY` في ملف `.env` أو احفظ المفتاح من «إعدادات الذكاء → مزودو الذكاء».",
      };
    }

    return { success: false, message: "مزود غير مدعوم أو مفتاح API مفقود" };
  } catch (e: unknown) {
    const raw = e instanceof Error ? e.message : JSON.stringify(e);
    const low = raw.toLowerCase();
    if (
      provider === "gemini" &&
      (low.includes("resource_exhausted") ||
        low.includes("quota") ||
        low.includes("429") ||
        low.includes("rate limit") ||
        low.includes("exceeded your current quota"))
    ) {
      return {
        success: false,
        message:
          "تجاوزت حصة Google (429). انتظر دقيقة ثم أعد المحاولة، أو راجع الحدود والفوترة في Google AI Studio. إن استمرّت المشكلة احذف المفتاح القديم من «تحديث المفتاح» واترك الاعتماد على AI_INTEGRATIONS_GEMINI_API_KEY في .env فقط.",
      };
    }
    if (
      provider === "gemini" &&
      (low.includes("api_key_invalid") ||
        low.includes("api key not valid") ||
        low.includes("invalid_argument") ||
        /"reason"\s*:\s*"api_key_invalid"/i.test(raw))
    ) {
      return {
        success: false,
        message:
          "Google رفض المفتاح. إن كان عندك مفتاح صحيح في .env لكن سبق أن حفظت مفتاحاً من الواجهة: احذف الصف من قاعدة البيانات أو اضغط «تحديث المفتاح» والصق المفتاح الصحيح ثم احفظ، أو احذف المفتاح من الإعدادات واعتمد على .env فقط. تحقق أيضاً من تفعيل Generative Language API وقيود المفتاح في Google Cloud.",
      };
    }
    const short = raw.length > 280 ? `${raw.slice(0, 280)}…` : raw;
    return { success: false, message: `فشل الاتصال: ${short}` };
  }
}
