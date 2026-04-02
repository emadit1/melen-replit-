import React, { useState, useEffect, useRef, useMemo } from "react";
import { Palette, Clock, Key, MessageSquare, Shield, Globe, Send, CheckCircle2, AlertCircle, Eye, EyeOff, RotateCcw, Loader2, Upload, X, Pipette, Plus, Edit3, Trash2, Save, Bot, Copy, Briefcase } from "lucide-react";
import { parseCompanyProfileJson, defaultMelenCompanyProfile, type CompanyProfileData } from "@workspace/company-profile";
import { CompanyProfileFormSection } from "@/components/CompanyProfileFormSection";
import { useGetSettings, useUpdateSettings } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { useTour } from "@/context/TourContext";
import { apiFetch } from "@/lib/api";
import { Link } from "wouter";

interface CannedResponse {
  id: number;
  title: string;
  content: string;
  category: string | null;
  is_shared: boolean;
  created_by: number;
  created_at: string;
}

type TabId = "general" | "brand" | "companyProfile" | "hours" | "whatsapp" | "telegram" | "canned" | "security";

const TOUR_STEP_TAB_MAP: Record<string, TabId> = {
  "whatsapp-setup": "whatsapp",
  "test-message": "whatsapp",
  "business-hours": "hours",
};

/** أساس HTTPS فقط — إن وُجد سطر ngrok كاملاً (`https://… -> http://localhost:8080`) يُؤخذ الجزء الأول فقط. */
function normalizeTelegramPublicBaseInput(raw: string): string {
  const t = raw.trim();
  if (!t) return "";
  const first = t.split(/\s*(?:->|→)\s*/)[0]?.trim() ?? t;
  try {
    const u = new URL(first);
    if (u.protocol !== "http:" && u.protocol !== "https:") return first;
    return `${u.protocol}//${u.host}`;
  } catch {
    const m = t.match(/https:\/\/[^\s<>"']+/i);
    return m ? m[0].replace(/\/$/, "") : first;
  }
}

export default function Settings() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [activeTab, setActiveTab] = useState<TabId>("general");
  const { data: settings, isLoading, refetch } = useGetSettings();
  const updateMutation = useUpdateSettings();
  const { resetTour, isActive: tourActive, steps, currentStep } = useTour();

  useEffect(() => {
    if (tourActive && steps[currentStep]) {
      const requiredTab = TOUR_STEP_TAB_MAP[steps[currentStep].id];
      if (requiredTab && requiredTab !== activeTab) {
        setActiveTab(requiredTab);
      }
    }
  }, [tourActive, currentStep, steps, activeTab]);

  const [brandName, setBrandName] = useState("");
  const [brandColor, setBrandColor] = useState("#E85C36");
  const [brandLogo, setBrandLogo] = useState("");
  const [businessStart, setBusinessStart] = useState("09:00");
  const [businessEnd, setBusinessEnd] = useState("17:00");
  const [businessDays, setBusinessDays] = useState<number[]>([0, 1, 2, 3, 4]);
  const [slaHours, setSlaHours] = useState(24);
  const [sessionAgent, setSessionAgent] = useState(480);
  const [sessionSupervisor, setSessionSupervisor] = useState(240);

  const [waPhoneNumberId, setWaPhoneNumberId] = useState("");
  const [waVerifyToken, setWaVerifyToken] = useState("");
  const [waAccessToken, setWaAccessToken] = useState("");
  const [waTestPhone, setWaTestPhone] = useState("");
  const [waAccessTokenSet, setWaAccessTokenSet] = useState(false);
  const [showAccessToken, setShowAccessToken] = useState(false);

  const [tgBotUsername, setTgBotUsername] = useState("");
  const [tgBotToken, setTgBotToken] = useState("");
  const [tgTestChatId, setTgTestChatId] = useState("");
  const [tgTokenSet, setTgTokenSet] = useState(false);
  const [showTgToken, setShowTgToken] = useState(false);
  const [tgWebhookSecret, setTgWebhookSecret] = useState<string | null>(null);
  const [tgSetWebhookStatus, setTgSetWebhookStatus] = useState<"idle" | "loading" | "ok" | "err">("idle");
  const [tgSetWebhookMsg, setTgSetWebhookMsg] = useState("");
  const [tgTestStatus, setTgTestStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [tgTestError, setTgTestError] = useState("");
  const [tgWebhookInfo, setTgWebhookInfo] = useState<string | null>(null);
  const [tgWebhookInfoLoading, setTgWebhookInfoLoading] = useState(false);
  const [tgSanadAutoReply, setTgSanadAutoReply] = useState(false);
  /** نطاق HTTPS يدوي (محلي/ngrok) — يُحفظ في المتصفح لأن تليجرام لا يقبل localhost */
  const [tgPublicBaseOverride, setTgPublicBaseOverride] = useState("");

  const [companyProfile, setCompanyProfile] = useState<CompanyProfileData>(() => defaultMelenCompanyProfile());

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [testStatus, setTestStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [testError, setTestError] = useState("");

  const logoInputRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();

  useEffect(() => {
    try {
      const s = localStorage.getItem("melen_telegram_public_base");
      if (s) {
        const n = normalizeTelegramPublicBaseInput(s);
        setTgPublicBaseOverride(n);
        if (n && n !== s) localStorage.setItem("melen_telegram_public_base", n);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const { data: tgSuggestedBase } = useQuery<{ base_url: string | null }>({
    queryKey: ["telegram-suggested-public-base"],
    queryFn: () => apiFetch("/telegram/suggested-public-base"),
    enabled: isAdmin,
  });

  const { data: cannedResponses = [] } = useQuery<CannedResponse[]>({
    queryKey: ["canned-responses"],
    queryFn: () => apiFetch("/canned-responses"),
    enabled: activeTab === "canned",
  });
  const [editingCanned, setEditingCanned] = useState<Partial<CannedResponse> | null>(null);
  const [isNewCanned, setIsNewCanned] = useState(false);

  const saveCannedMutation = useMutation({
    mutationFn: (data: Partial<CannedResponse>) => {
      if (data.id) {
        const { id, ...body } = data;
        return apiFetch(`/canned-responses/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      }
      return apiFetch("/canned-responses", { method: "POST", body: JSON.stringify(data) });
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["canned-responses"] }); setEditingCanned(null); setIsNewCanned(false); },
  });

  const deleteCannedMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/canned-responses/${id}`, { method: "DELETE" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["canned-responses"] }),
  });

  useEffect(() => {
    if (settings) {
      setBrandName(settings.brand_name || "");
      setBrandColor(settings.brand_color || "#E85C36");
      setBrandLogo(settings.brand_logo || "");
      setBusinessStart(settings.business_hours_start || "09:00");
      setBusinessEnd(settings.business_hours_end || "17:00");
      setBusinessDays(settings.business_days || [0, 1, 2, 3, 4]);
      setSlaHours(settings.sla_default_hours || 24);
      setSessionAgent(settings.session_timeout_agent || 480);
      setSessionSupervisor(settings.session_timeout_supervisor || 240);
      setWaPhoneNumberId(settings.wa_phone_number_id || "");
      setWaTestPhone(settings.wa_test_phone || "");
      setWaAccessTokenSet(settings.wa_access_token_set || false);
      const s = settings as Record<string, unknown>;
      setTgTestChatId(typeof s.telegram_test_chat_id === "string" ? s.telegram_test_chat_id : "");
      setTgBotUsername(typeof s.telegram_bot_username === "string" ? s.telegram_bot_username : "");
      setTgTokenSet(!!s.telegram_bot_token_set);
      setTgWebhookSecret(typeof s.telegram_webhook_secret === "string" ? s.telegram_webhook_secret : null);
      setTgSanadAutoReply(!!s.telegram_sanad_auto_reply);
      const cp = (settings as { company_profile?: unknown }).company_profile;
      const cpStr = typeof cp === "string" ? cp : cp != null ? JSON.stringify(cp) : null;
      setCompanyProfile(parseCompanyProfileJson(cpStr));
    }
  }, [settings]);

  const tabs: { id: TabId; label: string; icon: any; adminOnly?: boolean }[] = [
    { id: "general", label: "إعدادات عامة", icon: Globe },
    { id: "brand", label: "هوية النظام", icon: Palette },
    { id: "companyProfile", label: "ملف الشركة", icon: Briefcase, adminOnly: true },
    { id: "hours", label: "ساعات العمل", icon: Clock, adminOnly: false },
    { id: "whatsapp", label: "واتساب", icon: MessageSquare, adminOnly: true },
    { id: "telegram", label: "تليجرام", icon: Bot, adminOnly: true },
    { id: "canned", label: "ردود جاهزة", icon: Key },
    { id: "security", label: "الأمان والجلسات", icon: Shield, adminOnly: true },
  ];

  const visibleTabs = tabs.filter(t => !t.adminOnly || isAdmin);

  /** أولوية: VITE_PUBLIC_APP_URL → لصق ngrok في الحقل أدناه → ما يعيده الخادم (PUBLIC_APP_URL) → عنوان الصفحة */
  const vitePublicAppUrl = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim().replace(/\/$/, "") || "";
  const telegramPublicBase = useMemo(() => {
    const clean = (s: string) => s.trim().replace(/\/$/, "");
    if (vitePublicAppUrl) return clean(vitePublicAppUrl);
    if (tgPublicBaseOverride.trim()) return clean(normalizeTelegramPublicBaseInput(tgPublicBaseOverride));
    const fromServer = tgSuggestedBase?.base_url;
    if (fromServer && fromServer.trim()) return clean(fromServer);
    if (typeof window !== "undefined") return clean(window.location.origin);
    return "";
  }, [vitePublicAppUrl, tgPublicBaseOverride, tgSuggestedBase?.base_url]);

  const tgWebhookBaseIsUnsafe = useMemo(() => {
    const b = telegramPublicBase.toLowerCase();
    return !b || b.startsWith("http://localhost") || b.startsWith("http://127.0.0.1");
  }, [telegramPublicBase]);

  const telegramBaseSourceLabel = vitePublicAppUrl
    ? "من VITE_PUBLIC_APP_URL"
    : tgPublicBaseOverride.trim()
      ? "من الحقل اليدوي (متصفحك)"
      : tgSuggestedBase?.base_url
        ? "من الخادم (PUBLIC_APP_URL / Replit)"
        : "من عنوان الصفحة الحالي";

  const handleSave = async () => {
    setSaveStatus("saving");
    try {
      const payload: Record<string, string | number | number[] | boolean> = {};
      if (activeTab === "general") {
        payload.sla_default_hours = slaHours;
      } else if (activeTab === "brand") {
        payload.brand_name = brandName;
        payload.brand_color = brandColor;
        payload.brand_logo = brandLogo;
      } else if (activeTab === "companyProfile") {
        await updateMutation.mutateAsync({
          data: { company_profile: JSON.stringify(companyProfile) } as Record<string, string>,
        });
        await refetch();
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2000);
        return;
      } else if (activeTab === "hours") {
        payload.business_hours_start = businessStart;
        payload.business_hours_end = businessEnd;
        payload.business_days = businessDays;
        payload.sla_default_hours = slaHours;
      } else if (activeTab === "whatsapp") {
        payload.wa_phone_number_id = waPhoneNumberId;
        payload.wa_test_phone = waTestPhone;
        if (waVerifyToken) payload.wa_verify_token = waVerifyToken;
        if (waAccessToken) payload.wa_access_token = waAccessToken;
      } else if (activeTab === "telegram") {
        await apiFetch("/settings", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...(tgBotToken.trim() ? { telegram_bot_token: tgBotToken.trim() } : {}),
            telegram_bot_username: tgBotUsername.trim() || null,
            telegram_test_chat_id: tgTestChatId.trim() || null,
            telegram_sanad_auto_reply: tgSanadAutoReply,
          }),
        });
        await refetch();
        setTgBotToken("");
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2000);
        return;
      } else if (activeTab === "security") {
        payload.session_timeout_agent = sessionAgent;
        payload.session_timeout_supervisor = sessionSupervisor;
      }

      await updateMutation.mutateAsync({ data: payload });
      await refetch();
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch {
      setSaveStatus("error");
      setTimeout(() => setSaveStatus("idle"), 3000);
    }
  };

  const handleSendTest = async () => {
    const to = waTestPhone.trim();
    if (!to) {
      setTestStatus("error");
      setTestError("اكتب «رقم الاختبار (المستلم)» قبل الإرسال.");
      setTimeout(() => setTestStatus("idle"), 4000);
      return;
    }
    setTestStatus("sending");
    setTestError("");
    try {
      await apiFetch("/wa/send-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to,
          message: "أهلاً بيك 👋 — رسالة تجريبية من نظام ميلن.",
          ...(waPhoneNumberId.trim() ? { phone_number_id: waPhoneNumberId.trim() } : {}),
          ...(waAccessToken.trim() ? { access_token: waAccessToken.trim() } : {}),
        }),
      });
      setTestStatus("sent");
      setTimeout(() => setTestStatus("idle"), 3000);
    } catch (e) {
      setTestStatus("error");
      setTestError(e instanceof Error ? e.message : "فشل إرسال الرسالة التجريبية");
      setTimeout(() => setTestStatus("idle"), 5000);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("حجم الملف أكبر من 2 ميجابايت");
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === "string") {
        setBrandLogo(ev.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const dayNames = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
  const toggleDay = (day: number) => {
    setBusinessDays(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  };

  const colorPresets = ["#E85C36", "#2563EB", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#0EA5E9", "#14B8A6", "#DC2626", "#7C3AED"];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto h-full flex flex-col md:flex-row gap-6">
      <div className="w-full md:w-64 shrink-0">
        <div className="mb-6">
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">الإعدادات</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">تخصيص النظام حسب احتياجك</p>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-2 flex flex-row md:flex-col gap-1 overflow-x-auto">
          {visibleTabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              data-tour={tab.id === "whatsapp" ? "whatsapp-settings" : undefined}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? "bg-primary/10 text-primary"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50"
              }`}
            >
              <tab.icon className="w-5 h-5" />
              {tab.label}
            </button>
          ))}
        </div>

        {isAdmin && (
          <button
            onClick={resetTour}
            className="mt-4 w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 text-sm font-bold transition-colors"
            data-tour="restart-tour"
          >
            <RotateCcw className="w-4 h-4" />
            أعد الجولة الإرشادية
          </button>
        )}
      </div>

      <div className="flex-1 bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col">
        <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-1">
            {visibleTabs.find(t => t.id === activeTab)?.label}
          </h3>
        </div>

        <div className="p-6 md:p-8 space-y-8 flex-1 overflow-y-auto">
          {activeTab === "brand" && (
            <>
              <section className="space-y-4">
                <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">شعار الشركة</h4>
                <div className="flex items-center gap-6">
                  <div className="w-32 h-32 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center overflow-hidden">
                    {brandLogo ? (
                      <img src={brandLogo} alt="شعار الشركة" className="w-full h-full object-contain p-2" />
                    ) : (
                      <span className="text-4xl font-black text-primary">{brandName?.charAt(0) || "م"}</span>
                    )}
                  </div>
                  <div className="space-y-3">
                    <div className="flex gap-2">
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/svg+xml,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                      <button
                        onClick={() => logoInputRef.current?.click()}
                        className="bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-white px-4 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-50 transition-colors shadow-sm flex items-center gap-2"
                      >
                        <Upload className="w-4 h-4" />
                        رفع شعار
                      </button>
                      {brandLogo && (
                        <button
                          onClick={() => setBrandLogo("")}
                          className="text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 px-4 py-2.5 rounded-lg text-sm font-bold transition-colors flex items-center gap-2"
                        >
                          <X className="w-4 h-4" />
                          إزالة
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">يُفضل صورة بخلفية شفافة بصيغة PNG أو SVG أو WebP. الحد الأقصى 2 ميجابايت.</p>
                  </div>
                </div>
              </section>

              <section className="space-y-4">
                <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">اللون الرئيسي</h4>
                <div className="flex items-center gap-4 flex-wrap">
                  <div className="relative group">
                    <div className="w-14 h-14 rounded-xl shadow-lg border-2 border-white dark:border-slate-800 cursor-pointer overflow-hidden" style={{ backgroundColor: brandColor }}>
                      <input
                        type="color"
                        value={brandColor}
                        onChange={(e) => setBrandColor(e.target.value)}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        title="اختر لوناً مخصصاً"
                      />
                    </div>
                    <div className="absolute -bottom-1 -end-1 w-5 h-5 bg-white dark:bg-slate-700 rounded-full border border-slate-200 dark:border-slate-600 flex items-center justify-center shadow-sm pointer-events-none">
                      <Pipette className="w-3 h-3 text-slate-500" />
                    </div>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    {colorPresets.map(color => (
                      <button
                        key={color}
                        onClick={() => setBrandColor(color)}
                        className={`w-9 h-9 rounded-full border-2 hover:scale-110 transition-transform ${brandColor === color ? "border-slate-800 dark:border-white scale-110 ring-2 ring-offset-2 ring-slate-400" : "border-transparent"}`}
                        style={{ backgroundColor: color }}
                        title={color}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={brandColor}
                      onChange={(e) => {
                        const v = e.target.value;
                        if (/^#[0-9A-Fa-f]{0,6}$/.test(v)) setBrandColor(v);
                      }}
                      className="w-28 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-sm font-mono text-center focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white"
                      dir="ltr"
                      placeholder="#E85C36"
                    />
                  </div>
                </div>
              </section>

              <section className="space-y-4 max-w-md">
                <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">اسم الشركة / النظام</h4>
                <input
                  type="text"
                  value={brandName}
                  onChange={e => setBrandName(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium"
                  placeholder="اسم النظام"
                />
              </section>
            </>
          )}

          {activeTab === "general" && (
            <section className="space-y-4">
              <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">إعدادات عامة</h4>
              <div className="max-w-md space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">مهلة SLA الافتراضية (ساعات)</label>
                  <input
                    type="number"
                    value={slaHours}
                    onChange={e => setSlaHours(parseInt(e.target.value) || 24)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium"
                    min={1}
                  />
                </div>
              </div>
            </section>
          )}

          {activeTab === "companyProfile" && isAdmin && (
            <CompanyProfileFormSection
              companyProfile={companyProfile}
              setCompanyProfile={setCompanyProfile}
              showMelenDefaultsReset
            />
          )}

          {activeTab === "hours" && (
            <section className="space-y-6" data-tour="business-hours">
              <div className="max-w-md space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">بداية الدوام</label>
                  <input
                    type="time"
                    value={businessStart}
                    onChange={e => setBusinessStart(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">نهاية الدوام</label>
                  <input
                    type="time"
                    value={businessEnd}
                    onChange={e => setBusinessEnd(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-3">أيام العمل</label>
                <div className="flex flex-wrap gap-2">
                  {dayNames.map((name, idx) => (
                    <button
                      key={idx}
                      onClick={() => toggleDay(idx)}
                      className={`px-4 py-2 rounded-xl text-sm font-bold transition-all ${
                        businessDays.includes(idx)
                          ? "bg-primary text-white shadow-lg shadow-primary/20"
                          : "bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {activeTab === "whatsapp" && isAdmin && (
            <section className="space-y-6">
              <div className="rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/80 dark:bg-violet-950/30 p-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="text-slate-900 dark:text-white">سند والواتساب:</strong> تعليمات الرد تُحمّل تلقائياً على الخادم — تحدث مع سند من{" "}
                <Link href="/copilot" className="font-bold text-primary hover:underline">
                  المساعد سند
                </Link>
                . الرسائل الواردة تظهر في{" "}
                <Link href="/inbox" className="font-bold text-primary hover:underline">
                  صندوق الوارد
                </Link>
                . زر «إرسال تجريبي» هنا لاختبار اتصال Meta فقط.
              </div>
              <div className="max-w-lg space-y-5">
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">Phone Number ID</label>
                  <input
                    type="text"
                    value={waPhoneNumberId}
                    onChange={e => setWaPhoneNumberId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium font-mono"
                    placeholder="مثال: 123456789012345"
                    dir="ltr"
                  />
                  <p className="text-xs text-slate-400 mt-1">معرف رقم الهاتف من لوحة تحكم Meta Business</p>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">Access Token</label>
                  <div className="relative">
                    <input
                      type={showAccessToken ? "text" : "password"}
                      value={waAccessToken}
                      onChange={e => setWaAccessToken(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 pe-12 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium font-mono"
                      placeholder={waAccessTokenSet ? "محفوظ بالفعل - أدخل قيمة جديدة للتحديث" : "أدخل Access Token"}
                      dir="ltr"
                    />
                    <button
                      onClick={() => setShowAccessToken(!showAccessToken)}
                      className="absolute top-1/2 -translate-y-1/2 end-3 text-slate-400 hover:text-slate-600"
                    >
                      {showAccessToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {waAccessTokenSet && !waAccessToken && (
                    <p className="text-xs text-green-500 mt-1 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> محفوظ
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">Verify Token</label>
                  <input
                    type="text"
                    value={waVerifyToken}
                    onChange={e => setWaVerifyToken(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium font-mono"
                    placeholder="رمز التحقق للويب هوك"
                    dir="ltr"
                  />
                </div>

                <div className="border-t border-slate-100 dark:border-slate-700 pt-5">
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">رقم الاختبار (المستلم)</label>
                  <input
                    type="text"
                    value={waTestPhone}
                    onChange={e => setWaTestPhone(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium font-mono"
                    placeholder="مثال: 15551234567 أو +966501234567"
                    dir="ltr"
                    data-tour="test-phone"
                  />
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    الرقم الذي يستقبل رسالة الاختبار من واتساب (غالباً نفس الرقم المضاف كـ Test number في Meta، أو أي رقم مسموح لحسابك). زر «إرسال تجريبي» يستخدم القيم المكتوبة أعلاه حتى قبل «حفظ»؛ إن تركت Access Token فارغاً يُستخدم المفتاح المحفوظ.
                  </p>
                </div>

                <div className="flex items-center gap-3" data-tour="send-test">
                  <button
                    onClick={handleSendTest}
                    disabled={testStatus === "sending"}
                    className="flex items-center gap-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-green-600/20 transition-all"
                  >
                    {testStatus === "sending" ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    إرسال رسالة تجريبية
                  </button>
                  {testStatus === "sent" && (
                    <span className="text-green-600 text-sm font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> تم الإرسال
                    </span>
                  )}
                  {testStatus === "error" && (
                    <span className="text-red-500 text-sm font-medium flex items-center gap-1">
                      <AlertCircle className="w-4 h-4" /> {testError}
                    </span>
                  )}
                </div>
              </div>
            </section>
          )}

          {activeTab === "telegram" && isAdmin && (
            <section className="space-y-6">
              <div className="max-w-lg space-y-5">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  أنشئ بوتاً من <a href="https://t.me/BotFather" className="text-primary font-bold hover:underline" target="_blank" rel="noreferrer">BotFather</a>، انسخ <strong>رمز البوت</strong> (يبدأ عادة بـ <code className="font-mono text-xs">123456:ABC...</code>)، ثم احفظه هنا. للويبهوك تحتاج نطاقاً عاماً (HTTPS).
                </p>

                <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/90 dark:bg-sky-950/40 p-4 space-y-2">
                  <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">
                    النطاق العام HTTPS لمسار الويبهوك
                  </label>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    على <strong>localhost</strong>: شغّل نفقاً مثل{" "}
                    <code className="font-mono text-[11px] bg-white/80 dark:bg-slate-800 px-1 rounded">ngrok http 8080</code>{" "}
                    (يوجّه لـ API حيث يوجد <code className="font-mono text-[11px]">/api</code>) ثم الصق <strong>رابط HTTPS فقط</strong> (مثل{" "}
                    <code className="font-mono text-[11px]">https://xxxx.ngrok-free.dev</code>) — <strong>لا</strong> تلصق سطر الطرفية كاملاً مع{" "}
                    <code className="font-mono text-[11px]">-&gt; localhost</code>. يُحفظ في هذا المتصفح فقط.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      dir="ltr"
                      value={tgPublicBaseOverride}
                      onChange={(e) => {
                        const v = e.target.value;
                        setTgPublicBaseOverride(v);
                        try {
                          if (v.trim()) localStorage.setItem("melen_telegram_public_base", v.trim());
                          else localStorage.removeItem("melen_telegram_public_base");
                        } catch {
                          /* ignore */
                        }
                      }}
                      onBlur={() => {
                        const n = normalizeTelegramPublicBaseInput(tgPublicBaseOverride);
                        if (n !== tgPublicBaseOverride) {
                          setTgPublicBaseOverride(n);
                          try {
                            if (n) localStorage.setItem("melen_telegram_public_base", n);
                            else localStorage.removeItem("melen_telegram_public_base");
                          } catch {
                            /* ignore */
                          }
                        }
                      }}
                      className="flex-1 bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-700 rounded-lg py-2 px-3 text-sm font-mono text-slate-800 dark:text-white"
                      placeholder="https://xxxx.ngrok-free.app"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setTgPublicBaseOverride("");
                        try {
                          localStorage.removeItem("melen_telegram_public_base");
                        } catch {
                          /* ignore */
                        }
                      }}
                      className="text-xs font-bold text-sky-800 dark:text-sky-200 bg-sky-100 dark:bg-sky-900/60 px-3 py-2 rounded-lg shrink-0"
                    >
                      مسح النطاق اليدوي
                    </button>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400" dir="ltr">
                    <span className="text-slate-500 dark:text-slate-500">المفعّل للويبهوك:</span>{" "}
                    <code className="font-mono break-all">{telegramPublicBase || "(فارغ)"}</code>
                    <span className="text-slate-500 ms-1">— {telegramBaseSourceLabel}</span>
                  </p>
                </div>

                {!tgWebhookBaseIsUnsafe && telegramPublicBase ? (
                  <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium rounded-lg bg-emerald-50 dark:bg-emerald-900/30 px-3 py-2 border border-emerald-200 dark:border-emerald-800" dir="ltr">
                    Webhook base جاهز لـ HTTPS: <code className="font-mono">{telegramPublicBase}</code>
                  </p>
                ) : null}
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">اسم مستخدم البوت (Username)</label>
                  <div className="relative">
                    <span className="absolute top-1/2 -translate-y-1/2 start-3 text-slate-400 text-sm font-mono" dir="ltr">
                      @
                    </span>
                    <input
                      type="text"
                      value={tgBotUsername}
                      onChange={(e) => setTgBotUsername(e.target.value.replace(/^@+/, "").replace(/\s/g, ""))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 ps-8 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium font-mono"
                      placeholder="MyCompanySupport_bot"
                      dir="ltr"
                      autoComplete="off"
                    />
                  </div>
                  <p className="text-xs text-slate-400 mt-1">نفس الاسم الذي أنشأته في BotFather (بدون @ يُضاف تلقائياً). للتذكرة فقط وليس بديلاً عن الرمز.</p>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">رمز البوت (Bot Token)</label>
                  <div className="relative">
                    <input
                      type={showTgToken ? "text" : "password"}
                      value={tgBotToken}
                      onChange={(e) => setTgBotToken(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 pe-12 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium font-mono"
                      placeholder={tgTokenSet ? "محفوظ — أدخل رمزاً جديداً للاستبدال" : "الصق رمز البوت من BotFather"}
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={() => setShowTgToken(!showTgToken)}
                      className="absolute top-1/2 -translate-y-1/2 end-3 text-slate-400 hover:text-slate-600"
                    >
                      {showTgToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {tgTokenSet && !tgBotToken && (
                    <p className="text-xs text-green-500 mt-1 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> تم حفظ رمز البوت
                    </p>
                  )}
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-4">
                  <input
                    id="tg-sanad-auto"
                    type="checkbox"
                    checked={tgSanadAutoReply}
                    onChange={async (e) => {
                      const v = e.target.checked;
                      setTgSanadAutoReply(v);
                      try {
                        await apiFetch("/settings", {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ telegram_sanad_auto_reply: v }),
                        });
                        await refetch();
                      } catch {
                        setTgSanadAutoReply(!v);
                      }
                    }}
                    className="mt-1 rounded border-slate-300"
                  />
                  <label htmlFor="tg-sanad-auto" className="text-sm leading-relaxed cursor-pointer">
                    <span className="font-bold text-slate-800 dark:text-slate-100">رد تلقائي بـ «سند» + سلة</span>
                    <p className="text-slate-500 dark:text-slate-400 mt-1 text-xs">
                      عند تفعيل الويبهوك: يُولَّد رد كمساعد سند (نفس مهمة Copilot): سياسة العلامة وملف الشركة، بحث سلة، قاعدة المعرفة المنشورة، وآخر حتى 24 رسالة في نفس الدردشة كسياق. يُحفظ التفعيل فوراً عند وضع علامة هنا. يستهلك مزود الذكاء؛ يُنصح برمز سلة صالح وتفعيل Copilot في «إعدادات الذكاء».
                    </p>
                  </label>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">معرف دردشة الاختبار (Chat ID)</label>
                  <input
                    type="text"
                    value={tgTestChatId}
                    onChange={(e) => setTgTestChatId(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium font-mono"
                    placeholder="رقم معرفك أو المجموعة (للرسالة التجريبية)"
                    dir="ltr"
                  />
                  <p className="text-xs text-slate-400 mt-1">أرسل رسالة لبوتك ثم استخدم @userinfobot لمعرفة chat id.</p>
                </div>

                {tgWebhookSecret && (
                  <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 space-y-2">
                    <p className="text-xs font-bold text-amber-900 dark:text-amber-200">مسار استقبال الويبهوك (انسخه أو سجّله تلقائياً)</p>
                    <div className="flex items-center gap-2 bg-white dark:bg-slate-800 rounded-lg p-2 border border-amber-200 dark:border-amber-700">
                      <code className="text-xs font-mono break-all flex-1" dir="ltr">
                        {`${telegramPublicBase}/api/telegram/webhook/${tgWebhookSecret}`}
                      </code>
                      <button
                        type="button"
                        onClick={() =>
                          navigator.clipboard.writeText(
                            `${telegramPublicBase}/api/telegram/webhook/${tgWebhookSecret}`,
                          )
                        }
                        className="text-amber-700 dark:text-amber-300 shrink-0"
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={tgSetWebhookStatus === "loading"}
                      onClick={async () => {
                        setTgSetWebhookStatus("loading");
                        setTgSetWebhookMsg("");
                        try {
                          const r = await apiFetch<{ message?: string; url?: string }>("/telegram/set-webhook", {
                            method: "POST",
                            body: JSON.stringify({ public_base_url: telegramPublicBase }),
                          });
                          setTgSetWebhookStatus("ok");
                          setTgSetWebhookMsg(r?.message || "تم");
                        } catch (e) {
                          setTgSetWebhookStatus("err");
                          setTgSetWebhookMsg(e instanceof Error ? e.message : "فشل");
                        }
                      }}
                      className="text-sm font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/50 px-4 py-2 rounded-lg hover:bg-amber-200 dark:hover:bg-amber-800/50 disabled:opacity-50"
                    >
                      {tgSetWebhookStatus === "loading" ? "جارٍ التسجيل…" : "تسجيل الويبهوك عند تليجرام (setWebhook)"}
                    </button>
                    {tgSetWebhookStatus === "ok" && <p className="text-xs text-green-600 font-bold">{tgSetWebhookMsg}</p>}
                    {tgSetWebhookStatus === "err" && <p className="text-xs text-red-500 font-bold">{tgSetWebhookMsg}</p>}
                    <button
                      type="button"
                      disabled={tgWebhookInfoLoading}
                      onClick={async () => {
                        setTgWebhookInfoLoading(true);
                        setTgWebhookInfo(null);
                        try {
                          const j = await apiFetch<{
                            ok?: boolean;
                            result?: {
                              url?: string;
                              pending_update_count?: number;
                              last_error_message?: string;
                            };
                          }>("/telegram/webhook-info");
                          const r = j.result;
                          const line = j.ok
                            ? `URL: ${r?.url || "(فارغ)"}\nمعلّق: ${r?.pending_update_count ?? "—"}\nآخر خطأ: ${r?.last_error_message || "—"}`
                            : JSON.stringify(j, null, 2);
                          setTgWebhookInfo(line);
                        } catch (e) {
                          setTgWebhookInfo(e instanceof Error ? e.message : "فشل");
                        } finally {
                          setTgWebhookInfoLoading(false);
                        }
                      }}
                      className="text-sm font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 px-4 py-2 rounded-lg hover:bg-amber-50 dark:hover:bg-slate-700 disabled:opacity-50"
                    >
                      {tgWebhookInfoLoading ? "جارٍ الاستعلام…" : "التحقق من الويبهوك عند تليجرام"}
                    </button>
                    {tgWebhookInfo ? (
                      <pre className="text-xs font-mono whitespace-pre-wrap break-all bg-white dark:bg-slate-800 p-2 rounded border border-amber-200 dark:border-amber-800" dir="ltr">
                        {tgWebhookInfo}
                      </pre>
                    ) : null}
                    {tgWebhookBaseIsUnsafe ? (
                      <p className="text-xs text-red-600 dark:text-red-400 font-bold leading-relaxed">
                        تليجرام لا يقبل ويبهوك على <code className="font-mono">localhost</code>. الصق أعلى صفحة HTTPS عام (ngrok أو نشر الإنتاج) ثم اضغط «تسجيل الويبهوك»، أو عيّن{" "}
                        <code className="font-mono">PUBLIC_APP_URL</code> على الخادم.
                      </p>
                    ) : null}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={async () => {
                      setTgTestStatus("sending");
                      setTgTestError("");
                      try {
                        await apiFetch("/telegram/send-test", { method: "POST" });
                        setTgTestStatus("sent");
                        setTimeout(() => setTgTestStatus("idle"), 3000);
                      } catch (e) {
                        setTgTestStatus("error");
                        setTgTestError(e instanceof Error ? e.message : "فشل");
                        setTimeout(() => setTgTestStatus("idle"), 5000);
                      }
                    }}
                    disabled={tgTestStatus === "sending"}
                    className="flex items-center gap-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-lg shadow-sky-600/20"
                  >
                    {tgTestStatus === "sending" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    إرسال تجريبي لتليجرام
                  </button>
                  {tgTestStatus === "sent" && (
                    <span className="text-green-600 text-sm font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> تم الإرسال
                    </span>
                  )}
                  {tgTestStatus === "error" && (
                    <span className="text-red-500 text-sm font-medium flex items-center gap-1">
                      <AlertCircle className="w-4 h-4" /> {tgTestError}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-xl">
                  «إرسال تجريبي» يثبت اتصال البوت فقط (نفس نص الرسالة التجريبية دائماً). اختبار <strong>رد سند</strong>: أرسل أنت رسالة من تطبيق تليجرام للبوت بعد تفعيل «رد تلقائي سند + سلة».
                </p>
              </div>
            </section>
          )}

          {activeTab === "security" && isAdmin && (
            <section className="space-y-6">
              <div className="max-w-md space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">مهلة جلسة الوكيل (دقائق)</label>
                  <input
                    type="number"
                    value={sessionAgent}
                    onChange={e => setSessionAgent(parseInt(e.target.value) || 480)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium"
                    min={1}
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">مهلة جلسة المشرف (دقائق)</label>
                  <input
                    type="number"
                    value={sessionSupervisor}
                    onChange={e => setSessionSupervisor(parseInt(e.target.value) || 240)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium"
                    min={1}
                  />
                </div>
              </div>
            </section>
          )}

          {activeTab === "canned" && (
            <section className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">الردود الجاهزة</h4>
                  <p className="text-xs text-slate-400 mt-0.5">ردود سريعة جاهزة يستخدمها فريق الدعم</p>
                </div>
                <button
                  onClick={() => { setEditingCanned({ title: "", content: "", category: "", is_shared: true }); setIsNewCanned(true); }}
                  className="bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm hover:bg-primary/90 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  رد جديد
                </button>
              </div>

              {editingCanned && (
                <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">العنوان *</label>
                      <input
                        type="text"
                        value={editingCanned.title || ""}
                        onChange={e => setEditingCanned({ ...editingCanned, title: e.target.value })}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="مثال: ترحيب"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">التصنيف</label>
                      <input
                        type="text"
                        value={editingCanned.category || ""}
                        onChange={e => setEditingCanned({ ...editingCanned, category: e.target.value })}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                        placeholder="مثال: عام، شحن، مرتجعات"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">المحتوى *</label>
                    <textarea
                      rows={3}
                      value={editingCanned.content || ""}
                      onChange={e => setEditingCanned({ ...editingCanned, content: e.target.value })}
                      className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                      placeholder="نص الرد الجاهز..."
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={editingCanned.is_shared ?? true} onChange={e => setEditingCanned({ ...editingCanned, is_shared: e.target.checked })} className="w-4 h-4 rounded border-slate-300 text-primary" />
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">مشترك مع كل الفريق</span>
                    </label>
                    <div className="flex gap-2">
                      <button onClick={() => { setEditingCanned(null); setIsNewCanned(false); }} className="px-4 py-1.5 text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors">إلغاء</button>
                      <button
                        onClick={() => editingCanned && saveCannedMutation.mutate(editingCanned)}
                        disabled={!editingCanned.title?.trim() || !editingCanned.content?.trim() || saveCannedMutation.isPending}
                        className="bg-primary text-white px-4 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 disabled:opacity-50 hover:bg-primary/90 transition-colors"
                      >
                        {saveCannedMutation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                        حفظ
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {cannedResponses.length === 0 && !editingCanned ? (
                <div className="text-center py-12 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                  <Key className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
                  <p className="text-sm font-bold text-slate-500">لا توجد ردود جاهزة بعد</p>
                  <p className="text-xs text-slate-400 mt-1">أضف ردوداً سريعة لتسهيل عمل فريق الدعم</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {cannedResponses.map(cr => (
                    <div key={cr.id} className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-xl p-4 flex items-start justify-between gap-3 group hover:border-primary/20 transition-colors">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="font-bold text-sm text-slate-800 dark:text-white">{cr.title}</span>
                          {cr.category && <span className="text-[10px] px-2 py-0.5 bg-slate-100 dark:bg-slate-700 rounded-full text-slate-500 font-medium">{cr.category}</span>}
                        </div>
                        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed">{cr.content}</p>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button onClick={() => { setEditingCanned({ ...cr }); setIsNewCanned(false); }} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-primary transition-colors">
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => { if (confirm("حذف هذا الرد؟")) deleteCannedMutation.mutate(cr.id); }} className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-slate-400 hover:text-red-500 transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>

        {activeTab !== "canned" && (
          <div className="p-6 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-3">
            <button
              onClick={handleSave}
              disabled={saveStatus === "saving"}
              className="flex items-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 hover:-translate-y-0.5 transition-all disabled:opacity-50"
            >
              {saveStatus === "saving" && <Loader2 className="w-4 h-4 animate-spin" />}
              {saveStatus === "saved" && <CheckCircle2 className="w-4 h-4" />}
              {saveStatus === "error" && <AlertCircle className="w-4 h-4" />}
              {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ" : saveStatus === "error" ? "خطأ في الحفظ" : "حفظ التغييرات"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
