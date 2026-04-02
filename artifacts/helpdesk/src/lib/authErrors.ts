/** خطأ شبكة/وكيل فقط — لا نكرره في نموذج الدخول إن كان الشريط يوضح أن الـ API متوقف */
export function isBackendUnreachableMessage(msg: string | undefined | null): boolean {
  const s = (msg ?? "").trim();
  if (!s) return false;
  return (
    s.includes("الخادم الخلفي غير متصل") ||
    s.includes("الخادم الخلفي غير يعمل") ||
    s.includes("pnpm dev") ||
    (s.includes("8080") && (s.includes("API") || s.includes("الخادم") || s.includes("شغّل"))) ||
    /تعذر الاتصال بالخادم|لا يمكن الوصول للخادم/i.test(s)
  );
}

/** رسائل عربية واضحة بدل "HTTP 500 Internal Server Error" */
export function humanizeApiError(raw: string | undefined | null): string {
  const s = (raw ?? "").trim();
  if (!s) {
    return "حدث خطأ من الخادم بدون تفاصيل. تأكد أن الـ API يعمل على المنفذ 8080 وأن الجداول مُنشأة (pnpm --filter @workspace/db push).";
  }
  /** نفس نص Vite عندما لا يصل الـ proxy لـ 8080 — لا نكرر فقرة README كاملة */
  if (
    s.includes("الخادم الخلفي غير يعمل") ||
    (s.includes("8080") && (s.includes("README") || s.includes("انظر رسالة")))
  ) {
    return "الخادم الخلفي غير متصل. من جذر المشروع شغّل الـ API: pnpm dev:api في نافذة منفصلة، أو استخدم pnpm dev لتشغيل الواجهة والـ API معاً. ثم حدّث الصفحة.";
  }
  if (/^HTTP\s+50[023]/i.test(s) && /Internal Server Error|Bad Gateway|Service Unavailable/i.test(s)) {
    return "لا يمكن الوصول للخادم الخلفي. شغّل الـ API في نافذة طرفية منفصلة على المنفذ 8080، ثم حدّث الصفحة.";
  }
  if (/ECONNREFUSED|NetworkError|Failed to fetch/i.test(s)) {
    return "تعذر الاتصال بالخادم. تأكد أن الـ API يعمل على http://127.0.0.1:8080";
  }
  return s.replace(/^HTTP\s+\d+(\s+[^\s]+)?\s*:\s*/i, "").trim() || s;
}
