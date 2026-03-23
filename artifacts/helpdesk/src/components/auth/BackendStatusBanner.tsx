import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type Status = "checking" | "ok" | "down";

export function BackendStatusBanner() {
  const [status, setStatus] = useState<Status>("checking");

  const check = () => {
    setStatus("checking");
    fetch(`${BASE}/api/healthz`, { method: "GET" })
      .then((r) => {
        setStatus(r.ok ? "ok" : "down");
      })
      .catch(() => setStatus("down"));
  };

  useEffect(() => {
    check();
  }, []);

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
          <span className="font-bold">الـ API غير متاح.</span> افتح PowerShell في مجلد المشروع وشغّل:
          <code className="mt-1 block rounded-lg bg-black/30 px-2 py-1.5 font-mono text-[10px] text-amber-200/90 whitespace-pre-wrap" dir="ltr">
            {`$env:DATABASE_URL="postgresql://..."\n$env:PORT="8080"\ncorepack pnpm --filter ./artifacts/api-server exec tsx ./src/index.ts`}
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
