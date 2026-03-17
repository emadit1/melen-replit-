import React, { useState, useEffect, useRef } from "react";
import { Palette, Clock, Key, MessageSquare, Shield, Globe, Send, CheckCircle2, AlertCircle, Eye, EyeOff, RotateCcw, Loader2, Upload, X, Pipette } from "lucide-react";
import { useGetSettings, useUpdateSettings, useSendWaTestMessage } from "@workspace/api-client-react";
import { useAuth } from "@/context/AuthContext";
import { useTour } from "@/context/TourContext";
import { apiFetch } from "@/lib/api";

type TabId = "general" | "brand" | "hours" | "whatsapp" | "canned" | "security";

const TOUR_STEP_TAB_MAP: Record<string, TabId> = {
  "whatsapp-setup": "whatsapp",
  "test-message": "whatsapp",
  "business-hours": "hours",
};

export default function Settings() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [activeTab, setActiveTab] = useState<TabId>("general");
  const { data: settings, isLoading, refetch } = useGetSettings();
  const updateMutation = useUpdateSettings();
  const testMessageMutation = useSendWaTestMessage();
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

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [testStatus, setTestStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [testError, setTestError] = useState("");

  const logoInputRef = useRef<HTMLInputElement>(null);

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
    }
  }, [settings]);

  const tabs: { id: TabId; label: string; icon: any; adminOnly?: boolean }[] = [
    { id: "general", label: "إعدادات عامة", icon: Globe },
    { id: "brand", label: "هوية النظام", icon: Palette },
    { id: "hours", label: "ساعات العمل", icon: Clock, adminOnly: false },
    { id: "whatsapp", label: "واتساب", icon: MessageSquare, adminOnly: true },
    { id: "canned", label: "ردود جاهزة", icon: Key },
    { id: "security", label: "الأمان والجلسات", icon: Shield, adminOnly: true },
  ];

  const visibleTabs = tabs.filter(t => !t.adminOnly || isAdmin);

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
    setTestStatus("sending");
    setTestError("");
    try {
      await testMessageMutation.mutateAsync();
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
                    placeholder="مثال: 966501234567"
                    dir="ltr"
                    data-tour="test-phone"
                  />
                  <p className="text-xs text-slate-400 mt-1">رقم الهاتف الذي ستُرسل إليه الرسائل التجريبية</p>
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
            <section className="space-y-4">
              <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">الردود الجاهزة</h4>
              <p className="text-sm text-slate-500">قريباً - سيتم إضافة إدارة الردود الجاهزة هنا</p>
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
