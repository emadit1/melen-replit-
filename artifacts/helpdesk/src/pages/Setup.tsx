import React, { useState } from "react";
import { motion } from "framer-motion";
import { Building, User, Mail, Lock, Loader2 } from "lucide-react";
import { Link, useLocation } from "wouter";
import { AuthShell } from "@/components/auth/AuthShell";
import { BackendStatusBanner } from "@/components/auth/BackendStatusBanner";
import { humanizeApiError } from "@/lib/authErrors";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

export default function Setup() {
  const [, setLocation] = useLocation();
  const [company_name, setCompanyName] = useState("");
  const [full_name, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!company_name.trim() || !full_name.trim() || !email.trim() || !password) {
      setError("جميع الحقول مطلوبة");
      return;
    }
    setIsLoading(true);
    try {
      const res = await fetch(`${BASE}/api/auth/setup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          company_name: company_name.trim(),
          full_name: full_name.trim(),
          email: email.trim(),
          password,
        }),
      });
      const text = await res.text();
      let payload: { message?: string; token?: string } = {};
      try {
        payload = text ? (JSON.parse(text) as { message?: string; token?: string }) : {};
      } catch {
        payload = {};
      }
      if (!res.ok) {
        setError(
          humanizeApiError(
            payload.message || text || `خطأ ${res.status}`,
          ),
        );
        return;
      }
      if (payload.token) {
        localStorage.setItem("auth_token", payload.token);
        window.location.assign(BASE || "/");
        return;
      }
      setLocation("/login");
    } catch (e) {
      setError(
        humanizeApiError(
          e instanceof Error ? e.message : "تعذر الاتصال بالخادم",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      topSlot={<BackendStatusBanner />}
      title="إعداد أول مرة"
      subtitle="أنشئ شركتك وحساب المدير — مرة واحدة عند قاعدة بيانات فارغة."
      footer={
        <>
          لديك حساب؟{" "}
          <Link href="/login" className="text-primary font-bold hover:underline underline-offset-4">
            تسجيل الدخول
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-center text-sm font-medium leading-relaxed text-red-100"
            role="alert"
          >
            {error}
          </motion.div>
        )}

        <div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-400 mb-1.5">
            <Building className="w-3.5 h-3.5 text-primary/80" /> اسم الشركة *
          </label>
          <input
            type="text"
            value={company_name}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#060a14] py-3 px-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-primary/45 focus:ring-2 focus:ring-primary/15"
            placeholder="مثال: شركة التقنية"
          />
        </div>

        <div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-400 mb-1.5">
            <User className="w-3.5 h-3.5 text-primary/80" /> اسم المدير *
          </label>
          <input
            type="text"
            value={full_name}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-[#060a14] py-3 px-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-primary/45 focus:ring-2 focus:ring-primary/15"
            placeholder="الاسم الكامل"
          />
        </div>

        <div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-400 mb-1.5">
            <Mail className="w-3.5 h-3.5 text-primary/80" /> البريد *
          </label>
          <input
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full text-left rounded-xl border border-white/10 bg-[#060a14] py-3 px-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-primary/45 focus:ring-2 focus:ring-primary/15"
            placeholder="admin@example.com"
          />
        </div>

        <div>
          <label className="flex items-center gap-2 text-xs font-bold text-slate-400 mb-1.5">
            <Lock className="w-3.5 h-3.5 text-primary/80" /> كلمة المرور *
          </label>
          <input
            type="password"
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full text-left rounded-xl border border-white/10 bg-[#060a14] py-3 px-4 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-primary/45 focus:ring-2 focus:ring-primary/15"
            placeholder="••••••••"
          />
        </div>

        <button
          type="submit"
          disabled={isLoading}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-primary to-[#b45309] py-3.5 text-base font-bold text-white shadow-[0_14px_40px_-12px_rgba(232,92,54,0.7)] hover:brightness-105 transition-all disabled:opacity-60 mt-2"
        >
          {isLoading ? <Loader2 className="w-6 h-6 animate-spin" /> : "إنشاء والدخول"}
        </button>
      </form>
    </AuthShell>
  );
}
