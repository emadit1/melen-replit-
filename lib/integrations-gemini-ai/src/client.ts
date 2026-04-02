import { GoogleGenAI } from "@google/genai";

const isProd = process.env.NODE_ENV === "production";

const apiKey =
  process.env.AI_INTEGRATIONS_GEMINI_API_KEY?.trim() ||
  (!isProd ? "dev-placeholder-not-for-production" : "");

const customBaseUrl = process.env.AI_INTEGRATIONS_GEMINI_BASE_URL?.trim();

if (isProd && !apiKey) {
  throw new Error(
    "AI_INTEGRATIONS_GEMINI_API_KEY must be set in production.",
  );
}

if (!isProd && !process.env.AI_INTEGRATIONS_GEMINI_API_KEY) {
  // eslint-disable-next-line no-console -- dev-only notice
  console.warn(
    "[gemini] Using placeholder API config — set AI_INTEGRATIONS_GEMINI_API_KEY for AI features (تذاكر/مساعد ذكي).",
  );
}

const geminiClientOptions = customBaseUrl
  ? { httpOptions: { baseUrl: customBaseUrl } }
  : {};

/** مفتاح ديناميكي (لكل شركة) — لا يستخدم الـ singleton `ai`. */
export function createGeminiClient(resolvedApiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: resolvedApiKey,
    ...geminiClientOptions,
  });
}

export const ai = new GoogleGenAI({
  apiKey,
  ...geminiClientOptions,
});
