function clean(v: string): string {
  return v.trim().replace(/\s+/g, "");
}

export function normalizePublicBaseUrlInput(input: string): string {
  const v = clean(input || "");
  if (!v) return "";
  // إذا أُدخل النطاق بدون بروتوكول نضيف https افتراضياً
  if (!/^https?:\/\//i.test(v)) return `https://${v}`;
  return v;
}

export function getPublicAppBaseUrlFromEnv(): string {
  const candidates = [
    process.env.PUBLIC_APP_URL,
    process.env.APP_BASE_URL,
    process.env.REPLIT_DEV_DOMAIN ? `https://${process.env.REPLIT_DEV_DOMAIN}` : "",
  ]
    .map((x) => normalizePublicBaseUrlInput(x || ""))
    .filter(Boolean);
  return candidates[0] || "";
}

