import React, { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { motion } from "framer-motion";
import { Lock, Mail, Loader2, ArrowLeft } from "lucide-react";
import { Link, useLocation } from "wouter";
import { AuthShell } from "@/components/auth/AuthShell";
import { BackendStatusBanner } from "@/components/auth/BackendStatusBanner";
import { humanizeApiError, isBackendUnreachableMessage } from "@/lib/authErrors";
import type { BackendReachable } from "@/components/auth/BackendStatusBanner";

function formatLoginError(err: unknown): string {
  if (err && typeof err === "object" && "data" in err) {
    const data = (err as { data?: { message?: string } | null }).data;
    if (data?.message && typeof data.message === "string") {
      return data.message.trim();
    }
  }
  if (err instanceof Error) {
    const m = err.message.replace(/^HTTP\s+\d+(\s+[^\s]+)?\s*:\s*/i, "").trim();
    return m || err.message;
  }
  return "تعذر تسجيل الدخول. تحقق من الاتصال بالخادم.";
}

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [backendReachable, setBackendReachable] = useState<BackendReachable>(null);
  const [, setLocation] = useLocation();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError("");
    try {
      await login({ email, password });
      setLocation("/");
    } catch (err) {
      const msg = humanizeApiError(formatLoginError(err));
      /** لا نكرر نفس شرح «شغّل الـ API» في صندوق أحمر إذا الشريط أعلاه يقول إن الـ API متوقف */
      if (backendReachable === false && isBackendUnreachableMessage(msg)) {
        setError("");
      } else {
        setError(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      topSlot={<BackendStatusBanner onReachableChange={setBackendReachable} />}
      title={
        <>
          مرحباً بك في{" "}
          <span className="bg-clip-text text-transparent bg-gradient-to-l from-primary to-[#FF9F7A]">melen</span>
        </>
      }
      subtitle="سجّل دخولك للوصول إلى لوحة الدعم الفني"
      footer={
        <>
          أول مرة؟{" "}
          <Link href="/setup" className="text-primary font-bold hover:underline underline-offset-4">
            إعداد النظام (شركة + مدير)
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2.5 text-center text-sm font-semibold text-red-200"
            role="alert"
          >
            {error}
          </motion.div>
        )}

        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">البريد الإلكتروني</label>
          <p className="text-[11px] text-slate-500 leading-snug">
            تسجيل الدخول يكون بـ<strong className="text-slate-400"> البريد الإلكتروني</strong> وليس اسم مستخدم منفصل (مثال:{" "}
            <span className="font-mono text-slate-400" dir="ltr">admin@melen.sa</span>).
          </p>
          <div className="relative group">
            <Mail className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-primary transition-colors" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0c1220] py-3.5 ps-11 pe-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/20 transition-all text-left font-sans"
              dir="ltr"
              placeholder="name@company.com"
              autoComplete="username"
              required
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">كلمة المرور</label>
            <span className="text-[11px] text-slate-500">نسيتها؟ تواصل مع المدير</span>
          </div>
          <div className="relative group">
            <Lock className="absolute start-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-primary transition-colors" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#0c1220] py-3.5 ps-11 pe-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-primary/40 focus:ring-2 focus:ring-primary/20 transition-all text-left font-sans"
              dir="ltr"
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-primary to-[#d94e2a] py-3.5 text-base font-bold text-white shadow-[0_12px_40px_-12px_rgba(232,92,54,0.65)] hover:brightness-105 active:scale-[0.99] transition-all disabled:opacity-60 disabled:pointer-events-none"
        >
          {isLoading ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : (
            <>
              دخول للنظام
              <ArrowLeft className="w-5 h-5 opacity-90" />
            </>
          )}
        </button>

        <div className="relative pt-2">
          <div className="absolute inset-x-0 top-0 flex items-center gap-3">
            <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/15 to-transparent" />
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-500">أو</span>
            <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/15 to-transparent" />
          </div>
        </div>

        <button
          type="button"
          disabled
          title="قريباً"
          className="w-full flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] py-3 text-sm font-semibold text-slate-500 cursor-not-allowed opacity-60"
        >
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          الدخول بحساب جوجل (قريباً)
        </button>
      </form>
    </AuthShell>
  );
}
