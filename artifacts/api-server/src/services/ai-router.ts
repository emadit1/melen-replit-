import { ai } from "@workspace/integrations-gemini-ai";
import { db } from "@workspace/db";
import { aiTaskConfigs, aiUsageLogs, aiProviderConfigs } from "@workspace/db";
import { eq, and } from "drizzle-orm";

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

const DEFAULT_MODELS: Record<AITaskType, { provider: string; model: string }> = {
  classify: { provider: "gemini", model: "gemini-2.5-flash" },
  suggest_reply: { provider: "gemini", model: "gemini-2.5-flash" },
  summarize: { provider: "gemini", model: "gemini-2.5-flash" },
  sentiment: { provider: "gemini", model: "gemini-2.5-flash" },
  improve_text: { provider: "gemini", model: "gemini-2.5-flash" },
  translate: { provider: "gemini", model: "gemini-2.5-flash" },
  detect_duplicates: { provider: "gemini", model: "gemini-2.5-flash" },
  detect_escalation: { provider: "gemini", model: "gemini-2.5-flash" },
  copilot: { provider: "gemini", model: "gemini-2.5-flash" },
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
  ];
}

async function getTaskConfig(companyId: number, taskType: AITaskType) {
  const [config] = await db
    .select()
    .from(aiTaskConfigs)
    .where(and(eq(aiTaskConfigs.company_id, companyId), eq(aiTaskConfigs.task_type, taskType)));

  if (config) {
    return { provider: config.provider, model: config.model, isEnabled: config.is_enabled };
  }

  const defaults = DEFAULT_MODELS[taskType];
  return { provider: defaults.provider, model: defaults.model, isEnabled: true };
}

async function getProviderConfig(companyId: number, provider: string) {
  const [config] = await db
    .select()
    .from(aiProviderConfigs)
    .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, provider)));
  return config;
}

async function callGemini(prompt: string, systemPrompt: string | undefined, model: string, jsonMode: boolean): Promise<AIResponse> {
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

  const response = await ai.models.generateContent({
    model,
    contents,
    config,
  });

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
    const err = await response.text();
    throw new Error(`DeepSeek API error: ${response.status} ${err}`);
  }

  const data = (await response.json()) as Record<string, any>;
  const text = data.choices?.[0]?.message?.content ?? "";

  return {
    text,
    provider: "deepseek",
    model,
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

  let response: AIResponse;

  if (config.provider === "gemini") {
    response = await callGemini(req.prompt, req.systemPrompt, config.model, req.jsonMode ?? false);
  } else if (config.provider === "deepseek") {
    const providerConfig = await getProviderConfig(req.companyId, "deepseek");
    if (!providerConfig?.api_key_encrypted) {
      throw new Error("مفتاح DeepSeek API غير مكوّن. يرجى إدخاله من الإعدادات.");
    }
    response = await callDeepSeek(req.prompt, req.systemPrompt, config.model, providerConfig.api_key_encrypted, req.jsonMode ?? false);
  } else if (config.provider === "claude") {
    const providerConfig = await getProviderConfig(req.companyId, "claude");
    if (!providerConfig?.api_key_encrypted) {
      response = await callGemini(req.prompt, req.systemPrompt, "gemini-2.5-flash", req.jsonMode ?? false);
    } else {
      throw new Error("Claude integration requires API key configuration — coming soon");
    }
  } else {
    response = await callGemini(req.prompt, req.systemPrompt, "gemini-2.5-flash", req.jsonMode ?? false);
  }

  await logUsage(req, response);
  return response;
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

  const contents = [];
  if (req.systemPrompt) {
    contents.push({ role: "user" as const, parts: [{ text: req.systemPrompt }] });
    contents.push({ role: "model" as const, parts: [{ text: "فهمت. سأتبع هذه التعليمات." }] });
  }
  contents.push({ role: "user" as const, parts: [{ text: req.prompt }] });

  let fullText = "";
  const stream = await ai.models.generateContentStream({
    model: config.model,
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

  const response: AIResponse = {
    text: fullText,
    provider: config.provider,
    model: config.model,
  };

  await logUsage(req, response);
  onDone(fullText, response);
}

export async function testProviderConnection(provider: string, apiKey?: string): Promise<{ success: boolean; message: string }> {
  try {
    if (provider === "gemini") {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{ role: "user", parts: [{ text: "Say 'OK' in one word." }] }],
        config: { maxOutputTokens: 10 },
      });
      return { success: true, message: `الاتصال ناجح: ${response.text}` };
    }

    if (provider === "deepseek" && apiKey) {
      const response = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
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

    return { success: false, message: "مزود غير مدعوم أو مفتاح API مفقود" };
  } catch (e: any) {
    return { success: false, message: `فشل الاتصال: ${e.message}` };
  }
}
