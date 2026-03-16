import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import { Webhook, Key, Globe, Code, Plus, Trash2, Copy, Eye, EyeOff, ToggleLeft, ToggleRight, ExternalLink, MessageSquare } from "lucide-react";

type Tab = "webhooks" | "api-keys" | "portal" | "widget";

export default function Integrations() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<Tab>("webhooks");
  const [showCreate, setShowCreate] = useState(false);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const isAdmin = user?.role === "admin";

  const { data: webhooksData } = useQuery({
    queryKey: ["webhooks"],
    queryFn: () => apiFetch("/webhooks"),
    enabled: tab === "webhooks",
  });

  const { data: apiKeysData } = useQuery({
    queryKey: ["api-keys"],
    queryFn: () => apiFetch("/api-keys"),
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
    { id: "portal" as Tab, label: "بوابة الزبون", icon: Globe },
    { id: "widget" as Tab, label: "ودجت الدردشة", icon: MessageSquare },
  ];

  const webhooks = webhooksData?.webhooks || [];
  const apiKeys = apiKeysData?.api_keys || [];

  const companySlug = "melen";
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
                  {baseUrl}/portal
                </code>
                <button onClick={() => copyToClipboard(`${baseUrl}/portal`)} className="text-blue-600 hover:text-blue-800 transition-colors">
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <p>✓ الزبون يدخل برقم التذكرة + رقم الجوال</p>
              <p>✓ يرى حالة التذكرة والمحادثة</p>
              <p>✓ يتواصل مع فريق الدعم</p>
              <p>✓ واجهة بالعربي والإنجليزي</p>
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
              <p>✓ يأخذ رقم الجوال من الزبون</p>
              <p>✓ يفتح محادثة مباشرة مع فريق الدعم</p>
              <p>✓ قابل للتخصيص بألوان وشعار الشركة</p>
              <p>✓ يعمل على أي موقع</p>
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
