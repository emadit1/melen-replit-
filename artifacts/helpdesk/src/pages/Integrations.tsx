import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import { Webhook, Key, Globe, Code, Plus, Trash2, Copy, Eye, EyeOff, ToggleLeft, ToggleRight, MessageSquare, Mail, Star, ShoppingBag, Save, CheckCircle, AlertCircle } from "lucide-react";

type Tab = "webhooks" | "api-keys" | "portal" | "widget" | "email" | "google-reviews" | "salla";

export default function Integrations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("webhooks");
  const [showCreate, setShowCreate] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const isAdmin = user?.role === "admin";

  const { data: webhooksData } = useQuery<{ webhooks: unknown[] }>({
    queryKey: ["webhooks"],
    queryFn: () => apiFetch<{ webhooks: unknown[] }>("/webhooks"),
    enabled: tab === "webhooks",
  });

  const { data: apiKeysData } = useQuery<{ api_keys: unknown[] }>({
    queryKey: ["api-keys"],
    queryFn: () => apiFetch<{ api_keys: unknown[] }>("/api-keys"),
    enabled: tab === "api-keys",
  });

  const createWebhookMutation = useMutation({
    mutationFn: (body: any) => apiFetch("/webhooks", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["webhooks"] }); setShowCreate(false); },
  });

  const deleteWebhookMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/webhooks/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["webhooks"] }),
  });

  const toggleWebhookMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => apiFetch(`/webhooks/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["webhooks"] }),
  });

  const createApiKeyMutation = useMutation({
    mutationFn: (body: any) => apiFetch("/api-keys", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    onSuccess: (data) => { queryClient.invalidateQueries({ queryKey: ["api-keys"] }); setNewKey(data.key); setShowCreate(false); },
  });

  const deleteApiKeyMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/api-keys/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["api-keys"] }),
  });

  const tabs = [
    { id: "webhooks" as Tab, label: "Webhooks", icon: Webhook },
    { id: "api-keys" as Tab, label: "مفاتيح API", icon: Key },
    { id: "email" as Tab, label: "البريد الإلكتروني", icon: Mail },
    { id: "salla" as Tab, label: "سلة", icon: ShoppingBag },
    { id: "google-reviews" as Tab, label: "تقييمات Google", icon: Star },
    { id: "portal" as Tab, label: "بوابة الزبون", icon: Globe },
    { id: "widget" as Tab, label: "ودجت الدردشة", icon: MessageSquare },
  ];

  const webhooks = webhooksData?.webhooks || [];
  const apiKeys = apiKeysData?.api_keys || [];

  const { data: settingsData } = useQuery({
    queryKey: ["settings"],
    queryFn: () => apiFetch("/settings"),
  });
  const companySlug = (settingsData as any)?.company_slug || (settingsData as any)?.slug || "melen";
  const baseUrl = window.location.origin;

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2000);
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-white flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-violet-500 to-purple-600 rounded-xl flex items-center justify-center">
              <Webhook className="w-5 h-5 text-white" />
            </div>
            التكاملات
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">إدارة الربط مع الأنظمة الخارجية</p>
        </div>
      </div>

      <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/50 p-1 rounded-xl overflow-x-auto">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold whitespace-nowrap transition-all ${
              tab === t.id
                ? "bg-white dark:bg-slate-700 text-primary shadow-sm"
                : "text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300"
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "webhooks" && (
        <div className="space-y-4">
          {isAdmin && (
            <div className="flex justify-end">
              <button
                onClick={() => setShowCreate(true)}
                className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm shadow-lg shadow-primary/20"
              >
                <Plus className="w-4 h-4" />
                إضافة Webhook
              </button>
            </div>
          )}
          {webhooks.length === 0 ? (
            <div className="text-center py-12 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
              <Webhook className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-1">لا توجد Webhooks</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">أرسل إشعارات تلقائية لأنظمتك الخارجية عند حدوث أحداث</p>
            </div>
          ) : (
            webhooks.map((hook: any) => (
              <div key={hook.id} className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-800 dark:text-white text-sm">{hook.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono" dir="ltr">{hook.url}</p>
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {(hook.events || []).map((e: string) => (
                        <span key={e} className="bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded text-[10px] font-bold">{e}</span>
                      ))}
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      <button onClick={() => toggleWebhookMutation.mutate({ id: hook.id, enabled: !hook.enabled })}>
                        {hook.enabled ? <ToggleRight className="w-7 h-7 text-green-500" /> : <ToggleLeft className="w-7 h-7 text-slate-400" />}
                      </button>
                      <button onClick={() => deleteWebhookMutation.mutate(hook.id)} className="text-slate-400 hover:text-red-500 transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "api-keys" && (
        <div className="space-y-4">
          {newKey && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4">
              <p className="text-sm font-bold text-green-700 dark:text-green-300 mb-2">تم إنشاء المفتاح! احفظه الآن — لن يظهر مرة أخرى:</p>
              <div className="flex items-center gap-2 bg-white dark:bg-slate-800 rounded-lg p-3 border border-green-200 dark:border-green-700">
                <code className="text-xs text-slate-800 dark:text-slate-200 flex-1 font-mono break-all" dir="ltr">{newKey}</code>
                <button onClick={() => copyToClipboard(newKey)} className="text-green-600 hover:text-green-800 transition-colors">
                  <Copy className="w-4 h-4" />
                </button>
              </div>
              {copiedKey && <p className="text-xs text-green-600 mt-1">تم النسخ!</p>}
            </motion.div>
          )}

          {isAdmin && (
            <div className="flex justify-end">
              <button
                onClick={() => createApiKeyMutation.mutate({ name: `مفتاح API - ${new Date().toLocaleDateString("ar-SA")}` })}
                className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm shadow-lg shadow-primary/20"
              >
                <Plus className="w-4 h-4" />
                إنشاء مفتاح جديد
              </button>
            </div>
          )}

          {apiKeys.length === 0 && !newKey ? (
            <div className="text-center py-12 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
              <Key className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-1">لا توجد مفاتيح API</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">أنشئ مفتاح API للسماح بالوصول المبرمج لنظامك</p>
            </div>
          ) : (
            apiKeys.map((key: any) => (
              <div key={key.id} className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-slate-800 dark:text-white text-sm">{key.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono" dir="ltr">{key.key_prefix}...****</p>
                    <div className="flex gap-1 mt-2 flex-wrap">
                      {(key.permissions || []).map((p: string) => (
                        <span key={p} className="bg-violet-50 dark:bg-violet-900/20 text-violet-600 dark:text-violet-300 px-2 py-0.5 rounded text-[10px] font-bold">{p}</span>
                      ))}
                    </div>
                  </div>
                  {isAdmin && (
                    <button onClick={() => deleteApiKeyMutation.mutate(key.id)} className="text-slate-400 hover:text-red-500 transition-colors">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === "email" && <EmailSettings />}

      {tab === "salla" && <SallaSettings />}

      {tab === "google-reviews" && <GoogleReviewsTab />}

      {tab === "portal" && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
            <div className="flex items-center gap-3 mb-4">
              <Globe className="w-6 h-6 text-blue-500" />
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">بوابة الزبون الخارجية</h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">صفحة عامة يستطيع الزبون من خلالها متابعة تذكرته بدون تسجيل دخول</p>

            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-200 dark:border-blue-800">
              <p className="text-sm font-bold text-blue-700 dark:text-blue-300 mb-2">رابط البوابة:</p>
              <div className="flex items-center gap-2">
                <code className="text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-800 rounded-lg p-2 flex-1 font-mono" dir="ltr">
                  {baseUrl}/portal?company={companySlug}
                </code>
                <button onClick={() => copyToClipboard(`${baseUrl}/portal?company=${companySlug}`)} className="text-blue-600 hover:text-blue-800 transition-colors">
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <p>&#10003; الزبون يدخل برقم التذكرة + رقم الجوال</p>
              <p>&#10003; يرى حالة التذكرة والمحادثة</p>
              <p>&#10003; يتواصل مع فريق الدعم</p>
              <p>&#10003; واجهة بالعربي والإنجليزي</p>
            </div>
          </div>
        </div>
      )}

      {tab === "widget" && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
            <div className="flex items-center gap-3 mb-4">
              <MessageSquare className="w-6 h-6 text-green-500" />
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">ودجت الدردشة</h2>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">أضف زر دردشة على موقعك بسطر كود واحد</p>

            <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4 border border-green-200 dark:border-green-800">
              <p className="text-sm font-bold text-green-700 dark:text-green-300 mb-2">كود التضمين:</p>
              <div className="bg-slate-900 rounded-lg p-4 overflow-x-auto">
                <code className="text-xs text-green-400 font-mono whitespace-pre" dir="ltr">
{`<script src="${baseUrl}/api/widget/embed.js" 
  data-company="${companySlug}">
</script>`}
                </code>
              </div>
              <button
                onClick={() => copyToClipboard(`<script src="${baseUrl}/api/widget/embed.js" data-company="${companySlug}"></script>`)}
                className="mt-2 text-sm text-green-600 dark:text-green-400 font-bold flex items-center gap-1 hover:underline"
              >
                <Copy className="w-3.5 h-3.5" />
                نسخ الكود
              </button>
            </div>

            <div className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <p>&#10003; يأخذ رقم الجوال من الزبون</p>
              <p>&#10003; يفتح محادثة مباشرة مع فريق الدعم</p>
              <p>&#10003; قابل للتخصيص بألوان وشعار الشركة</p>
              <p>&#10003; يعمل على أي موقع</p>
            </div>
          </div>
        </div>
      )}

      <AnimatePresence>
        {showCreate && tab === "webhooks" && (
          <WebhookCreateModal
            onClose={() => setShowCreate(false)}
            onCreate={(data) => createWebhookMutation.mutate(data)}
            isPending={createWebhookMutation.isPending}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function EmailSettings() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["email-settings"],
    queryFn: () => apiFetch("/email/settings"),
  });

  const [form, setForm] = useState<any>({});
  const [saved, setSaved] = useState(false);

  const initForm = () => {
    if (data && !form._loaded) {
      setForm({ ...data, _loaded: true });
    }
  };
  if (data && !form._loaded) initForm();

  const saveMutation = useMutation({
    mutationFn: (body: any) => apiFetch("/email/settings", { method: "PATCH", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["email-settings"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const testMutation = useMutation({
    mutationFn: () => apiFetch("/email/test", { method: "POST" }),
  });

  const handleSave = () => {
    const { _loaded, configured, has_imap_password, has_smtp_password, ...rest } = form;
    saveMutation.mutate(rest);
  };

  if (isLoading) return <div className="text-center py-8 text-slate-500">جارٍ التحميل...</div>;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="flex items-center gap-3 mb-4">
          <Mail className="w-6 h-6 text-blue-500" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">إعدادات البريد الإلكتروني</h2>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">ربط البريد الإلكتروني لإرسال الردود واستقبال التذاكر</p>

        <div className="flex items-center gap-3 mb-6">
          <label className="text-sm font-bold text-slate-700 dark:text-slate-300">تفعيل البريد الإلكتروني</label>
          <button onClick={() => setForm({ ...form, enabled: !form.enabled })}>
            {form.enabled ? <ToggleRight className="w-7 h-7 text-green-500" /> : <ToggleLeft className="w-7 h-7 text-slate-400" />}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-600 pb-2">IMAP (استقبال البريد)</h3>
            <InputField label="الخادم (Host)" value={form.imap_host || ""} onChange={v => setForm({ ...form, imap_host: v })} dir="ltr" placeholder="imap.gmail.com" />
            <InputField label="المنفذ (Port)" value={form.imap_port || 993} onChange={v => setForm({ ...form, imap_port: Number(v) })} dir="ltr" type="number" />
            <InputField label="اسم المستخدم" value={form.imap_user || ""} onChange={v => setForm({ ...form, imap_user: v })} dir="ltr" placeholder="support@company.com" />
            <InputField label="كلمة المرور" value={form.imap_password || ""} onChange={v => setForm({ ...form, imap_password: v })} dir="ltr" type="password" placeholder={form.has_imap_password ? "********" : ""} />
          </div>

          <div className="space-y-4">
            <h3 className="text-sm font-black text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-600 pb-2">SMTP (إرسال البريد)</h3>
            <InputField label="الخادم (Host)" value={form.smtp_host || ""} onChange={v => setForm({ ...form, smtp_host: v })} dir="ltr" placeholder="smtp.gmail.com" />
            <InputField label="المنفذ (Port)" value={form.smtp_port || 587} onChange={v => setForm({ ...form, smtp_port: Number(v) })} dir="ltr" type="number" />
            <InputField label="اسم المستخدم" value={form.smtp_user || ""} onChange={v => setForm({ ...form, smtp_user: v })} dir="ltr" placeholder="support@company.com" />
            <InputField label="كلمة المرور" value={form.smtp_password || ""} onChange={v => setForm({ ...form, smtp_password: v })} dir="ltr" type="password" placeholder={form.has_smtp_password ? "********" : ""} />
          </div>
        </div>

        <div className="flex items-center gap-3 mt-6">
          <button
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm shadow-lg shadow-primary/20 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saveMutation.isPending ? "جارٍ الحفظ..." : "حفظ الإعدادات"}
          </button>
          <button
            onClick={() => testMutation.mutate()}
            disabled={testMutation.isPending}
            className="bg-blue-500 text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm shadow-lg shadow-blue-500/20 disabled:opacity-50"
          >
            {testMutation.isPending ? "جارٍ الاختبار..." : "اختبار SMTP"}
          </button>
          {saved && <span className="text-sm text-green-600 font-bold flex items-center gap-1"><CheckCircle className="w-4 h-4" /> تم الحفظ</span>}
          {testMutation.isSuccess && <span className="text-sm text-green-600 font-bold flex items-center gap-1"><CheckCircle className="w-4 h-4" /> الاتصال ناجح</span>}
          {testMutation.isError && <span className="text-sm text-red-500 font-bold flex items-center gap-1"><AlertCircle className="w-4 h-4" /> فشل الاتصال</span>}
        </div>
      </div>
    </div>
  );
}

function looksLikeMaskedToken(s: string): boolean {
  const t = s.trim();
  if (!t) return false;
  if (t === "••••••••" || t === "********") return true;
  if (/^[\u2022•*‧]+$/.test(t) && t.length < 64) return true;
  return false;
}

function SallaSettings() {
  const queryClient = useQueryClient();
  const { data: settingsData } = useQuery<Record<string, unknown>>({
    queryKey: ["settings"],
    queryFn: () => apiFetch("/settings"),
  });

  const [token, setToken] = useState("");
  const [saved, setSaved] = useState(false);
  /** يُفعّل زر الاختبار فوراً بعد حفظ ناجح حتى يكتمل إعادة جلب الإعدادات */
  const [justSavedToken, setJustSavedToken] = useState(false);
  const sallaTokenSet = Boolean(settingsData?.salla_token_set) || justSavedToken;

  const saveMutation = useMutation({
    mutationFn: (body: Record<string, string | null>) =>
      apiFetch("/settings", { method: "PATCH", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      setSaved(true);
      if (variables.salla_token !== undefined && variables.salla_token !== "" && variables.salla_token !== null) {
        setJustSavedToken(true);
      }
      if (variables.salla_token === "" || variables.salla_token === null) {
        setJustSavedToken(false);
      }
      setToken("");
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const testMutation = useMutation({
    mutationFn: async () => {
      const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
      const auth = localStorage.getItem("auth_token");
      const res = await fetch(`${BASE}/api/salla/test`, {
        headers: { Authorization: `Bearer ${auth}`, Accept: "application/json" },
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; detail?: string; ok?: boolean };
      if (!res.ok) {
        const msg = [data.message, data.detail].filter(Boolean).join(" — ");
        throw new Error(msg || res.statusText);
      }
      return data;
    },
    onSettled: () => {
      setJustSavedToken(false);
    },
  });

  function handleSave() {
    const t = token.trim();
    if (t === "" && sallaTokenSet) {
      if (!confirm("مسح رمز سلة من النظام؟")) return;
      saveMutation.mutate({ salla_token: "" });
      return;
    }
    if (t === "") {
      return;
    }
    if (looksLikeMaskedToken(t)) {
      return;
    }
    saveMutation.mutate({ salla_token: t });
  }

  const webhookUrl =
    typeof window !== "undefined" ? `${window.location.origin.replace(/\/$/, "")}/api/salla/webhook` : "";

  const canSave = token.trim() !== "" && !looksLikeMaskedToken(token);
  const canClearSaved = sallaTokenSet && token.trim() === "";

  function copyWebhookUrl() {
    if (webhookUrl) navigator.clipboard.writeText(webhookUrl);
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="flex items-center gap-3 mb-4">
          <ShoppingBag className="w-6 h-6 text-[#004CFF]" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">تكامل سلة (Salla)</h2>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">ربط متجرك في سلة لعرض بيانات الطلبات داخل التذاكر</p>

        <div className="space-y-4">
          {sallaTokenSet && (
            <p className="text-xs text-green-700 dark:text-green-400 font-bold flex items-center gap-1">
              <CheckCircle className="w-3.5 h-3.5" /> تم حفظ رمز وصول. أدخل رمزاً جديداً للاستبدال، أو اترك الحقل فارغاً واضغط حفظ لمسح الرمز.
            </p>
          )}

          <InputField
            label="رمز الوصول (Access Token)"
            value={token}
            onChange={setToken}
            dir="ltr"
            type="password"
            placeholder={sallaTokenSet ? "اترك فارغاً أو الصق رمزاً جديداً" : "الصق الرمز أو استخدم ويبهوك التطبيق أدناه"}
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleSave}
              disabled={(!canSave && !canClearSaved) || saveMutation.isPending}
              className="bg-gradient-to-r from-[#004CFF] to-[#0066FF] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm shadow-lg disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saveMutation.isPending ? "جارٍ الحفظ..." : "حفظ الرمز"}
            </button>
            <button
              type="button"
              onClick={() => {
                testMutation.reset();
                testMutation.mutate();
              }}
              disabled={testMutation.isPending || !sallaTokenSet}
              title={!sallaTokenSet ? "احفظ رمزاً صالحاً أولاً" : "يستدعي الخادم: GET /api/salla/test"}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-md disabled:opacity-40 disabled:cursor-not-allowed border border-emerald-700/20"
            >
              {testMutation.isPending ? "جارٍ الاختبار..." : "اختبار الاتصال مع سلة"}
            </button>
            {saved && <span className="text-sm text-green-600 font-bold flex items-center gap-1"><CheckCircle className="w-4 h-4" /> تم الحفظ</span>}
            {testMutation.isSuccess && <span className="text-sm text-green-600 font-bold flex items-center gap-1"><CheckCircle className="w-4 h-4" /> الاتصال ناجح</span>}
            {testMutation.isError && (
              <span className="text-sm text-red-500 font-bold flex items-center gap-1 max-w-md">
                <AlertCircle className="w-4 h-4 shrink-0" /> {(testMutation.error as Error)?.message || "فشل"}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            <strong className="text-slate-700 dark:text-slate-300">أين الاختبار؟</strong> الزر الأخضر «اختبار الاتصال مع سلة» يتصل بخادمك ثم بـ API سلة (طلب تجريبي). يجب أن يكون الرمز محفوظاً مسبقاً؛ إذا كان الزر باهتاً، حدّث الصفحة بعد الحفظ أو تأكد أن طلب الحفظ نجح.
          </p>
        </div>

        <div className="mt-6 bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4 border border-amber-200 dark:border-amber-800">
          <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200 mb-2">تطبيق شركاء سلة (الوضع السهل)</h3>
          <p className="text-xs text-amber-800 dark:text-amber-300 mb-2">
            في لوحة شركاء سلة، ضع رابط استقبال التنبيهات (Webhook) كالتالي — عند تثبيت التطبيق على المتجر يصل حدث{" "}
            <code className="font-mono bg-amber-100 dark:bg-amber-900/50 px-1 rounded">app.store.authorize</code> ويُحفظ الرمز تلقائياً.
          </p>
          {webhookUrl && (
            <div className="flex items-center gap-2 bg-white dark:bg-slate-800 rounded-lg p-2 border border-amber-200 dark:border-amber-700">
              <code className="text-xs font-mono break-all flex-1" dir="ltr">{webhookUrl}</code>
              <button
                type="button"
                onClick={copyWebhookUrl}
                className="text-amber-700 dark:text-amber-300 shrink-0"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
          )}
          <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">
            اختياري: عيّن <code className="font-mono">SALLA_COMPANY_ID</code> في الخادم إذا كان لديك أكثر من شركة في نفس قاعدة البيانات.
          </p>
          {webhookUrl.startsWith("http://localhost") || webhookUrl.startsWith("http://127.") ? (
            <p className="text-xs text-red-700 dark:text-red-300 mt-2 font-bold">
              الرابط أعلاه على localhost — سلة لا تستطيع إرسال الويبهوك إليه من الإنترنت. انشر التطبيق على نطاق عام (أو استخدم ngrok) وضع ذلك الرابط في لوحة شركاء سلة.
            </p>
          ) : null}
        </div>

        <div className="mt-4 bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-200 dark:border-blue-800">
          <h3 className="text-sm font-bold text-blue-700 dark:text-blue-300 mb-2">إدخال يدوي للرمز (بديل)</h3>
          <ol className="text-sm text-blue-600 dark:text-blue-400 space-y-1 list-decimal mr-4">
            <li>لوحة تحكم المتجر → الإعدادات → التطبيقات → إدارة API (أو انسخ الرمز من استجابة OAuth)</li>
            <li>الصق الرمز في الحقل أعلاه واحفظ</li>
          </ol>
        </div>

        <div className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <p>&#10003; عرض تفاصيل الطلب داخل التذكرة تلقائياً</p>
          <p>&#10003; البحث عن طلبات الزبون بالهاتف</p>
          <p>&#10003; عرض حالة الشحن والدفع</p>
        </div>
      </div>
    </div>
  );
}

function GoogleReviewsTab() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<any>({
    queryKey: ["google-reviews"],
    queryFn: () => apiFetch("/google-reviews"),
  });

  const [placeId, setPlaceId] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (data?.place_id && !placeId) {
      setPlaceId(data.place_id);
    }
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: (body: any) => apiFetch("/google-reviews/settings", { method: "PATCH", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["google-reviews"] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  const reviews = data?.reviews || [];
  const avgRating = data?.average_rating || 0;
  const totalReviews = data?.total_reviews || 0;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700 p-6">
        <div className="flex items-center gap-3 mb-4">
          <Star className="w-6 h-6 text-yellow-500" />
          <h2 className="text-lg font-bold text-slate-800 dark:text-white">تقييمات Google</h2>
        </div>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">عرض تقييمات Google Maps لمتابعة رضا الزبائن</p>

        <div className="space-y-4 mb-6">
          <InputField
            label="Google Place ID"
            value={placeId}
            onChange={setPlaceId}
            dir="ltr"
            placeholder="ChIJ..."
          />
          <div className="flex items-center gap-3">
            <button
              onClick={() => saveMutation.mutate({ google_place_id: placeId })}
              disabled={!placeId || saveMutation.isPending}
              className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm shadow-lg shadow-primary/20 disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {saveMutation.isPending ? "جارٍ الحفظ..." : "حفظ"}
            </button>
            {saved && <span className="text-sm text-green-600 font-bold flex items-center gap-1"><CheckCircle className="w-4 h-4" /> تم الحفظ</span>}
          </div>
        </div>

        {data?.configured && (
          <>
            <div className="flex items-center gap-6 bg-yellow-50 dark:bg-yellow-900/20 rounded-xl p-4 border border-yellow-200 dark:border-yellow-800 mb-4">
              <div className="text-center">
                <div className="text-3xl font-black text-yellow-600">{avgRating.toFixed(1)}</div>
                <div className="flex gap-0.5 mt-1">
                  {[1, 2, 3, 4, 5].map(s => (
                    <Star key={s} className={`w-4 h-4 ${s <= Math.round(avgRating) ? "text-yellow-500 fill-yellow-500" : "text-slate-300"}`} />
                  ))}
                </div>
              </div>
              <div>
                <div className="text-sm font-bold text-yellow-700 dark:text-yellow-300">{totalReviews} تقييم</div>
                <div className="text-xs text-yellow-600 dark:text-yellow-400">على Google Maps</div>
              </div>
            </div>

            {isLoading ? (
              <div className="text-center py-4 text-slate-500">جارٍ تحميل التقييمات...</div>
            ) : reviews.length > 0 ? (
              <div className="space-y-3">
                {reviews.map((r: any, i: number) => (
                  <div key={i} className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-4 border border-slate-200 dark:border-slate-600">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-800 dark:text-white">{r.author_name}</span>
                        <div className="flex gap-0.5">
                          {[1, 2, 3, 4, 5].map(s => (
                            <Star key={s} className={`w-3 h-3 ${s <= r.rating ? "text-yellow-500 fill-yellow-500" : "text-slate-300"}`} />
                          ))}
                        </div>
                      </div>
                      <span className="text-xs text-slate-500">{r.relative_time}</span>
                    </div>
                    {r.text && <p className="text-sm text-slate-600 dark:text-slate-300">{r.text}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-4 text-slate-500 text-sm">
                {data?.error || "لا توجد تقييمات حالياً"}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function InputField({ label, value, onChange, dir, placeholder, type }: {
  label: string; value: string | number; onChange: (v: string) => void; dir?: string; placeholder?: string; type?: string;
}) {
  return (
    <div>
      <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">{label}</label>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        type={type || "text"}
        dir={dir}
        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm outline-none focus:border-primary transition-colors"
      />
    </div>
  );
}

function WebhookCreateModal({ onClose, onCreate, isPending }: { onClose: () => void; onCreate: (data: any) => void; isPending: boolean }) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["ticket.created", "ticket.closed"]);

  const allEvents = [
    { value: "ticket.created", label: "تذكرة جديدة" },
    { value: "ticket.updated", label: "تحديث تذكرة" },
    { value: "ticket.closed", label: "إغلاق تذكرة" },
    { value: "ticket.assigned", label: "تعيين تذكرة" },
    { value: "note.created", label: "ملاحظة جديدة" },
    { value: "message.received", label: "رسالة واردة" },
    { value: "message.sent", label: "رسالة صادرة" },
  ];

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <h2 className="text-lg font-bold text-slate-800 dark:text-white mb-4">إضافة Webhook</h2>
        <div className="space-y-4">
          <div>
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">الاسم</label>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="مثال: نظام ERP"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm outline-none focus:border-primary transition-colors"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-1">رابط الاستقبال (URL)</label>
            <input
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://example.com/webhook"
              dir="ltr"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm outline-none focus:border-primary transition-colors font-mono"
            />
          </div>
          <div>
            <label className="text-xs font-bold text-slate-600 dark:text-slate-400 block mb-2">الأحداث</label>
            <div className="space-y-2">
              {allEvents.map(ev => (
                <label key={ev.value} className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={events.includes(ev.value)}
                    onChange={e => {
                      if (e.target.checked) setEvents([...events, ev.value]);
                      else setEvents(events.filter(x => x !== ev.value));
                    }}
                    className="rounded border-slate-300"
                  />
                  {ev.label}
                </label>
              ))}
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700"
            >
              إلغاء
            </button>
            <button
              onClick={() => name && url && onCreate({ name, url, events })}
              disabled={!name || !url || isPending}
              className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-primary to-[#FF7A52] shadow-lg disabled:opacity-50"
            >
              {isPending ? "جارٍ الإضافة..." : "إضافة"}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
