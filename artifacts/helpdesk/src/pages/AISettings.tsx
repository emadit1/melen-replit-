import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Cpu, Settings2, TestTube, Check, X, Eye, EyeOff, Sparkles } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface Provider {
  provider: string;
  is_enabled: boolean;
  has_api_key: boolean;
  updated_at?: string;
}

interface TaskConfig {
  task_type: string;
  label: string;
  provider: string;
  model: string;
  is_enabled: boolean;
  cost_tier: string;
  db_provider?: string | null;
  db_model?: string | null;
}

interface ModelOption {
  provider: string;
  model: string;
  costTier: string;
  label: string;
}

interface TestPayload {
  success: boolean;
  message: string;
}

const PROVIDER_META: Record<string, { label: string; color: string; icon: string }> = {
  gemini: { label: "Google Gemini", color: "from-blue-500 to-cyan-500", icon: "✦" },
  claude: { label: "Anthropic Claude", color: "from-orange-500 to-amber-500", icon: "◈" },
  deepseek: { label: "DeepSeek", color: "from-violet-500 to-purple-500", icon: "◆" },
  xai: { label: "xAI Grok", color: "from-slate-700 to-zinc-600", icon: "⬡" },
};

export default function AISettings() {
  const queryClient = useQueryClient();
  const [editingProvider, setEditingProvider] = useState<string | null>(null);
  /** مسودة مفتاح لكل مزود — لا نشارك حقلاً واحداً بين البطاقات */
  const [apiKeyDraft, setApiKeyDraft] = useState<Record<string, string>>({});
  const [showApiKey, setShowApiKey] = useState(false);
  /** نتيجة اختبار منفصلة لكل مزود (كانت نتيجة واحدة تُعرض على كل البطاقات) */
  const [testResults, setTestResults] = useState<Record<string, TestPayload>>({});
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const { data: providers = [], isLoading: loadingProviders } = useQuery<Provider[]>({
    queryKey: ["ai-providers"],
    queryFn: () => apiFetch("/ai/settings/providers"),
  });

  const { data: tasks = [], isLoading: loadingTasks } = useQuery<TaskConfig[]>({
    queryKey: ["ai-tasks"],
    queryFn: () => apiFetch("/ai/settings/tasks"),
  });

  const { data: models = [] } = useQuery<ModelOption[]>({
    queryKey: ["ai-models"],
    queryFn: () => apiFetch("/ai/settings/models"),
  });

  const updateProvider = useMutation({
    mutationFn: ({ provider, data }: { provider: string; data: Record<string, unknown> }) =>
      apiFetch(`/ai/settings/providers/${provider}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["ai-providers"] });
      setEditingProvider(null);
      setApiKeyDraft((prev) => {
        const next = { ...prev };
        delete next[variables.provider];
        return next;
      });
    },
  });

  const testConnection = useMutation({
    mutationFn: ({ provider, api_key }: { provider: string; api_key?: string }) =>
      apiFetch<TestPayload>(`/ai/settings/providers/${provider}/test`, {
        method: "POST",
        body: JSON.stringify({ api_key }),
      }),
    onMutate: (variables) => {
      setTestingProvider(variables.provider);
      setTestResults((prev) => {
        const next = { ...prev };
        delete next[variables.provider];
        return next;
      });
    },
    onSuccess: (data, variables) => {
      setTestResults((prev) => ({ ...prev, [variables.provider]: data }));
      setTestingProvider(null);
    },
    onError: (err: Error, variables) => {
      setTestResults((prev) => ({
        ...prev,
        [variables.provider]: { success: false, message: err.message || "فشل الطلب" },
      }));
      setTestingProvider(null);
    },
  });

  const updateTask = useMutation({
    mutationFn: ({ taskType, data }: { taskType: string; data: Record<string, unknown> }) =>
      apiFetch(`/ai/settings/tasks/${taskType}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["ai-tasks"] }),
  });

  if (loadingProviders || loadingTasks) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <div className="flex items-center gap-3 mb-1">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-[#FF7A52] flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white">إعدادات الذكاء الاصطناعي</h2>
            <p className="text-slate-500 text-sm font-medium">إعداد مزودي الذكاء الاصطناعي وتوجيه المهام</p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/90 dark:bg-slate-800/50 px-4 py-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <strong className="text-slate-900 dark:text-white">مساعد سند:</strong> الخادم يحمّل تلقائياً تعليمات خدمة العملاء (ملف مواصفات سند/واتساب في المشروع) مع{" "}
        <span className="font-bold">اسم الشركة ومعلوماتها من الإعدادات → العلامة / الشركة</span>. استخدم صفحة «المساعد سند» أو «اقتراح رد» في التذكرة — لا حاجة لنسخ برومبت يدوياً من هنا.
        {" "}
        مفاتيح <span className="font-mono text-xs">gsk_</span> (Groq) تُوجَّه إلى Groq. لاستخدام <strong className="text-slate-800 dark:text-white">سند مجاناً عبر Gemini</strong> بدل Groq: في <span className="font-mono text-xs">.env</span> عيّن <span className="font-mono text-xs">AI_INTEGRATIONS_GEMINI_API_KEY</span> و<span className="font-mono text-xs">COPILOT_USE_GEMINI=1</span> ثم أعد تشغيل الـ API. باقي المهام على Gemini أو التوجيه أدناه.
      </div>

      <section className="space-y-4">
        <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <Cpu className="w-5 h-5 text-primary" />
          مزودي الذكاء الاصطناعي
        </h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {providers.map((p) => {
            const meta = PROVIDER_META[p.provider] ?? {
              label: p.provider,
              color: "from-slate-500 to-slate-600",
              icon: "◇",
            };
            const draft = apiKeyDraft[p.provider] ?? "";
            const cardTest = testResults[p.provider];
            const isTestingThis = testingProvider === p.provider && testConnection.isPending;

            return (
              <motion.div
                key={p.provider}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden"
              >
                <div className={`h-1.5 bg-gradient-to-l ${meta.color}`} />
                <div className="p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{meta.icon}</span>
                      <div>
                        <h4 className="font-bold text-slate-800 dark:text-white">{meta.label}</h4>
                        <p className="text-xs text-slate-500">
                          {p.provider === "gemini"
                            ? p.has_api_key
                              ? "مفتاح محفوظ — أو استخدم AI_INTEGRATIONS_GEMINI_API_KEY على السيرفر"
                              : "ضع المفتاح في .env أو احفظه هنا (Google AI Studio)"
                            : p.provider === "xai"
                              ? p.has_api_key
                                ? "مفتاح محفوظ في DB — أو GROQ_API_KEY / XAI_API_KEY في .env (يُفضَّل حذف المفتاح القديم من البطاقة إن اعتمدت على .env)"
                                : "Groq (gsk_) في GROQ_API_KEY أو XAI_API_KEY؛ مفتاح xAI من console.x.ai هنا أو في .env"
                              : p.has_api_key
                                ? "المفتاح مُضاف"
                                : "يحتاج مفتاح API"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateProvider.mutate({ provider: p.provider, data: { is_enabled: !p.is_enabled } })}
                      className={`w-12 h-7 rounded-full transition-colors relative ${p.is_enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}
                    >
                      <span className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-all ${p.is_enabled ? "start-1" : "start-6"}`} />
                    </button>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const open = editingProvider !== p.provider;
                        setEditingProvider(open ? p.provider : null);
                        if (open) {
                          setShowApiKey(false);
                          setTestResults((prev) => {
                            const next = { ...prev };
                            delete next[p.provider];
                            return next;
                          });
                        }
                      }}
                      className="flex-1 text-xs font-bold px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
                    >
                      {p.has_api_key ? "تحديث المفتاح" : "إضافة مفتاح"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        testConnection.mutate({
                          provider: p.provider,
                          api_key: draft.trim() || undefined,
                        })
                      }
                      disabled={isTestingThis}
                      className="flex-1 text-xs font-bold px-3 py-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-colors flex items-center justify-center gap-1 disabled:opacity-60"
                    >
                      <TestTube className="w-3.5 h-3.5" />
                      {isTestingThis ? "جاري..." : "اختبار"}
                    </button>
                  </div>

                  <AnimatePresence>
                    {editingProvider === p.provider && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="mt-4 space-y-3">
                          <div className="relative">
                            <input
                              type={showApiKey ? "text" : "password"}
                              placeholder="أدخل مفتاح API كاملاً (مثلاً يبدأ بـ AIza لـ Google)..."
                              value={draft}
                              onChange={(e) =>
                                setApiKeyDraft((prev) => ({
                                  ...prev,
                                  [p.provider]: e.target.value,
                                }))
                              }
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 pe-10 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                              dir="ltr"
                              autoComplete="off"
                            />
                            <button type="button" onClick={() => setShowApiKey(!showApiKey)} className="absolute top-1/2 -translate-y-1/2 end-3 text-slate-400">
                              {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateProvider.mutate({
                                provider: p.provider,
                                data: { api_key: draft.trim() },
                              })
                            }
                            disabled={!draft.trim() || updateProvider.isPending}
                            className="w-full text-sm font-bold px-4 py-2.5 rounded-xl bg-primary text-white hover:bg-primary/90 transition-colors disabled:opacity-50"
                          >
                            حفظ المفتاح
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {cardTest && (
                    <div
                      className={`mt-3 text-xs font-medium p-2 rounded-lg flex items-start gap-1 break-words ${
                        cardTest.success
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                          : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                      }`}
                    >
                      {cardTest.success ? <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <X className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                      <span className="flex-1">{cardTest.message}</span>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-bold text-slate-800 dark:text-white flex items-center gap-2">
          <Settings2 className="w-5 h-5 text-primary" />
          توجيه المهام
        </h3>
        <p className="text-sm text-slate-500 font-medium">اختر النموذج المناسب لكل مهمة بناءً على الدقة والتكلفة</p>
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-start">
              <thead className="bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-700">
                <tr>
                  <th className="px-6 py-4 text-start text-xs font-bold text-slate-500 uppercase">المهمة</th>
                  <th className="px-6 py-4 text-start text-xs font-bold text-slate-500 uppercase">النموذج</th>
                  <th className="px-6 py-4 text-start text-xs font-bold text-slate-500 uppercase">التكلفة</th>
                  <th className="px-6 py-4 text-start text-xs font-bold text-slate-500 uppercase">الحالة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {tasks.map((task, i) => (
                  <motion.tr
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: i * 0.03 }}
                    key={task.task_type}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <span className="font-bold text-sm text-slate-800 dark:text-white">{task.label}</span>
                    </td>
                    <td className="px-6 py-4">
                      <select
                        value={`${task.provider}:${task.model}`}
                        onChange={(e) => {
                          const [provider, model] = e.target.value.split(":");
                          updateTask.mutate({ taskType: task.task_type, data: { provider, model } });
                        }}
                        className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-1.5 px-3 text-xs font-medium outline-none focus:ring-2 focus:ring-primary/20 min-w-[200px]"
                        dir="ltr"
                      >
                        {models.map((m) => (
                          <option key={`${m.provider}:${m.model}`} value={`${m.provider}:${m.model}`}>
                            {m.label} ({m.costTier})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`text-xs font-bold px-2 py-1 rounded-md ${
                          task.cost_tier === "رخيص"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400"
                            : task.cost_tier === "متوسط"
                              ? "bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400"
                              : "bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-400"
                        }`}
                      >
                        {task.cost_tier}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <button
                        type="button"
                        onClick={() => updateTask.mutate({ taskType: task.task_type, data: { is_enabled: !task.is_enabled } })}
                        className={`w-10 h-6 rounded-full transition-colors relative ${task.is_enabled ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`}
                      >
                        <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${task.is_enabled ? "start-0.5" : "start-[18px]"}`} />
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
