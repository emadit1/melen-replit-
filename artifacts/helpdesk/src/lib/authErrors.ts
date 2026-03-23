/** رسائل عربية واضحة بدل "HTTP 500 Internal Server Error" */
export function humanizeApiError(raw: string | undefined | null): string {
  const s = (raw ?? "").trim();
  if (!s) {
    return "حدث خطأ من الخادم بدون تفاصيل. تأكد أن الـ API يعمل على المنفذ 8080 وأن الجداول مُنشأة (pnpm --filter @workspace/db push).";
  }
  if (/^HTTP\s+50[023]/i.test(s) && /Internal Server Error|Bad Gateway|Service Unavailable/i.test(s)) {
    return "لا يمكن الوصول للخادم الخلفي. شغّل الـ API في نافذة طرفية منفصلة على المنفذ 8080، ثم حدّث الصفحة.";
  }
  if (/ECONNREFUSED|NetworkError|Failed to fetch/i.test(s)) {
    return "تعذر الاتصال بالخادم. تأكد أن الـ API يعمل على http://127.0.0.1:8080";
  }
  return s.replace(/^HTTP\s+\d+(\s+[^\s]+)?\s*:\s*/i, "").trim() || s;
}
