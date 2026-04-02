import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/** في التطوير: فحص مباشر لـ 8080 يتجاوز أي تعارض/مهلة في proxy الخاص بـ Vite */
const DEV_DIRECT_HEALTH = "http://127.0.0.1:8080/api/healthz";

type Status = "checking" | "ok" | "down";

export type BackendReachable = boolean | null;

async function probeHealth(): Promise<boolean> {
  if (import.meta.env.DEV) {
    try {
      const direct = await fetch(DEV_DIRECT_HEALTH, { method: "GET", cache: "no-store" });
      if (direct.ok) return true;
    } catch {
      /* API متوقف أو CORS — نجرّب عبر الوكيل */
    }
  }
  try {
    const r = await fetch(`${BASE}/api/healthz`, { method: "GET", cache: "no-store" });
    return r.ok;
  } catch {
    return false;
  }
}

export function BackendStatusBanner({
  onReachableChange,
}: {
  /** يُستدعى عند انتهاء الفحص أو بعد «إعادة المحاولة» — للصفحات التي تخفي رسالة خطأ مكررة */
  onReachableChange?: (reachable: BackendReachable) => void;
}) {
  const [status, setStatus] = useState<Status>("checking");

  const check = () => {
    setStatus("checking");
    onReachableChange?.(null);
    void probeHealth().then((ok) => {
      setStatus(ok ? "ok" : "down");
      onReachableChange?.(ok);
    });
  };

  useEffect(() => {
    check();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- مرة عند التحميل
  }, []);

  /** إن بدأ الـ API بعد ثوانٍ (مثلاً مع Vite) نحدّث دون ضغط «إعادة المحاولة» */
  useEffect(() => {
    if (status !== "down") return;
    const id = window.setInterval(() => {
      void probeHealth().then((ok) => {
        if (ok) {
          setStatus("ok");
          onReachableChange?.(true);
        }
      });
    }, 2000);
    const stop = window.setTimeout(() => window.clearInterval(id), 120_000);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(stop);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- التكرار كلما status=down فقط
  }, [status]);

  if (status === "checking") {
    return (
      <div className="mb-5 flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs text-slate-400">
        <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
        جاري التحقق من الاتصال بالخادم…
      </div>
    );
  }

  if (status === "ok") {
    return (
      <div className="mb-5 flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.08] px-4 py-2.5 text-xs font-medium text-emerald-200/90">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
        الخادم الخلفي متصل (8080)
      </div>
    );
  }

  return (
    <div className="mb-5 space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/[0.09] px-4 py-3 text-start">
      <div className="flex items-start gap-2">
        <AlertCircle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
        <div className="text-xs leading-relaxed text-amber-100/95">
          <span className="font-bold">الـ API غير متاح على المنفذ 8080.</span> انتظر بضع ثوانٍ إن كنت شغّلت <code className="font-mono text-[10px]">pnpm dev</code> — يُشغَّل الخادم تلقائياً مع Vite.
          <span className="block mt-1.5 text-amber-200/85">من جذر المشروع:</span>
          <code className="mt-1 block rounded-lg bg-black/30 px-2 py-1.5 font-mono text-[10px] text-amber-200/90 whitespace-pre-wrap" dir="ltr">
            pnpm dev
          </code>
          <span className="block mt-1.5 text-amber-200/85">أو يدوياً للـ API فقط:</span>
          <code className="mt-1 block rounded-lg bg-black/30 px-2 py-1.5 font-mono text-[10px] text-amber-200/90 whitespace-pre-wrap" dir="ltr">
            pnpm dev:api
          </code>
        </div>
      </div>
      <button
        type="button"
        onClick={check}
        className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2 text-xs font-bold text-white transition hover:bg-white/15"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        إعادة المحاولة
      </button>
    </div>
  );
}
