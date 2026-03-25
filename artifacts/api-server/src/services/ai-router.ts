import { ai } from "@workspace/integrations-gemini-ai";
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

async function getTaskConfig(companyId: number, taskType: AITaskType): Promise<TaskConfig> {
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

async function getProviderApiKey(companyId: number, provider: string): Promise<string | null> {
  const [config] = await db
    .select()
    .from(aiProviderConfigs)
    .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, provider)));

  if (!config?.api_key_encrypted) return null;
  if (!config.is_enabled) return null;

  try {
    return decryptApiKey(config.api_key_encrypted);
  } catch {
    return config.api_key_encrypted;
  }
}

async function isProviderEnabled(companyId: number, provider: string): Promise<boolean> {
  if (provider === "gemini") return true;

  const [config] = await db
    .select({ is_enabled: aiProviderConfigs.is_enabled })
    .from(aiProviderConfigs)
    .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, provider)));

  return config?.is_enabled ?? false;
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

  console.log("[callGemini] model:", model, "jsonMode:", jsonMode, "contentsLen:", contents.length);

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
    throw new Error(`Claude API error: ${response.status}`);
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
    response = await callGemini(req.prompt, req.systemPrompt, config.model, req.jsonMode ?? false);
  } else if (config.provider === "deepseek") {
    const apiKey = await getProviderApiKey(req.companyId, "deepseek");
    if (!apiKey) {
      throw new Error("مفتاح DeepSeek API غير مكوّن. يرجى إدخاله من الإعدادات.");
    }
    response = await callDeepSeek(req.prompt, req.systemPrompt, config.model, apiKey, req.jsonMode ?? false);
  } else if (config.provider === "claude") {
    const apiKey = await getProviderApiKey(req.companyId, "claude");
    if (!apiKey) {
      throw new Error("مفتاح Claude API غير مكوّن. يرجى إدخاله من الإعدادات.");
    }
    response = await callClaude(req.prompt, req.systemPrompt, config.model, apiKey, req.jsonMode ?? false);
  } else {
    response = await callGemini(req.prompt, req.systemPrompt, "gemini-2.5-flash", req.jsonMode ?? false);
  }

  await logUsage(req, response);
  return response;
}

async function streamGemini(
  req: AIRequest,
  config: TaskConfig,
  onChunk: (text: string) => void,
): Promise<AIResponse> {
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

  return { text: fullText, provider: "gemini", model: config.model };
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
    body: JSON.stringify({ model: config.model, messages, stream: true }),
  });

  if (!response.ok) {
    throw new Error(`${config.provider} streaming error: ${response.status}`);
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
      } catch { /* incomplete JSON, handled by buffering */ }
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
    throw new Error(`Claude streaming error: ${response.status}`);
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

  if (config.provider === "gemini") {
    response = await streamGemini(req, config, onChunk);
  } else if (config.provider === "deepseek") {
    const apiKey = await getProviderApiKey(req.companyId, "deepseek");
    if (!apiKey) throw new Error("مفتاح DeepSeek API غير مكوّن.");
    response = await streamOpenAICompatible(req, config, apiKey, "https://api.deepseek.com", onChunk);
  } else if (config.provider === "claude") {
    const apiKey = await getProviderApiKey(req.companyId, "claude");
    if (!apiKey) throw new Error("مفتاح Claude API غير مكوّن.");
    response = await streamClaude(req, config, apiKey, onChunk);
  } else {
    response = await streamGemini(req, { ...config, provider: "gemini", model: "gemini-2.5-flash" }, onChunk);
  }

  await logUsage(req, response);
  onDone(response.text, response);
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

    if (provider === "claude" && apiKey) {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-haiku-4-5",
          messages: [{ role: "user", content: "Say 'OK' in one word." }],
          max_tokens: 10,
        }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { success: true, message: "الاتصال ناجح" };
    }

    return { success: false, message: "مزود غير مدعوم أو مفتاح API مفقود" };
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "خطأ غير معروف";
    return { success: false, message: `فشل الاتصال: ${message}` };
  }
}
