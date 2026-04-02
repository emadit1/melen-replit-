import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, Plus, Trash2, ToggleLeft, ToggleRight, Play, AlertTriangle, Clock, Mail, UserCheck, RefreshCw, ShieldAlert, Timer, Edit3, ChevronDown, X } from "lucide-react";

const triggerLabels: Record<string, string> = {
  ticket_created: "عند إنشاء تذكرة جديدة",
  ticket_updated: "عند تحديث تذكرة",
  ticket_idle: "تذكرة بدون تحديث (خامدة)",
  ticket_no_customer_reply: "الزبون لم يرد",
  sla_warning: "تحذير SLA",
  sla_breached: "تجاوز SLA",
  customer_reply_after_close: "رد الزبون بعد الإغلاق",
  new_customer: "زبون جديد",
  round_robin: "توزيع تلقائي (Round Robin)",
  escalation: "تصعيد للمشرف",
};

const triggerIcons: Record<string, any> = {
  ticket_idle: Clock,
  ticket_no_customer_reply: AlertTriangle,
  sla_warning: Timer,
  sla_breached: ShieldAlert,
  escalation: ShieldAlert,
  round_robin: UserCheck,
  customer_reply_after_close: RefreshCw,
  new_customer: Mail,
  ticket_created: Zap,
  ticket_updated: Edit3,
};

const conditionFields: Record<string, { label: string; type: "number" | "select" | "text"; options?: { value: string; label: string }[] }> = {
  days_idle: { label: "أيام بدون تحديث", type: "number" },
  hours_idle: { label: "ساعات بدون تحديث", type: "number" },
  hours_no_response: { label: "ساعات بدون رد", type: "number" },
  warning_percent: { label: "نسبة التحذير (%)", type: "number" },
  priority: { label: "الأولوية", type: "select", options: [
    { value: "low", label: "منخفضة" },
    { value: "medium", label: "متوسطة" },
    { value: "high", label: "عالية" },
    { value: "urgent", label: "عاجلة" },
  ]},
  status: { label: "الحالة", type: "select", options: [
    { value: "open", label: "مفتوحة" },
    { value: "pending", label: "معلقة" },
    { value: "closed", label: "مغلقة" },
  ]},
  channel: { label: "القناة", type: "select", options: [
    { value: "whatsapp", label: "واتساب" },
    { value: "email", label: "بريد" },
    { value: "portal", label: "البوابة" },
    { value: "widget", label: "الودجت" },
  ]},
};

const actionFields: Record<string, { label: string; type: "select" | "text" | "none"; options?: { value: string; label: string }[] }> = {
  set_status: { label: "تغيير الحالة إلى", type: "select", options: [
    { value: "open", label: "مفتوحة" },
    { value: "pending", label: "معلقة" },
    { value: "closed", label: "مغلقة" },
  ]},
  set_priority: { label: "تغيير الأولوية إلى", type: "select", options: [
    { value: "low", label: "منخفضة" },
    { value: "medium", label: "متوسطة" },
    { value: "high", label: "عالية" },
    { value: "urgent", label: "عاجلة" },
  ]},
  assign_round_robin: { label: "توزيع تلقائي (Round Robin)", type: "none" },
  send_notification: { label: "إرسال إشعار", type: "text" },
  add_note: { label: "إضافة ملاحظة تلقائية", type: "text" },
  escalate: { label: "تصعيد للمشرف", type: "none" },
  close_ticket: { label: "إغلاق التذكرة", type: "none" },
  reopen_ticket: { label: "إعادة فتح التذكرة", type: "none" },
};

interface RuleFormState {
  name: string;
  description: string;
  trigger_type: string;
  conditions: Record<string, string | number>;
  actions: Record<string, string | boolean>;
}

const emptyForm: RuleFormState = {
  name: "",
  description: "",
  trigger_type: "",
  conditions: {},
  actions: {},
};

export default function Automation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showEditor, setShowEditor] = useState(false);
  const [editorMode, setEditorMode] = useState<"create" | "edit">("create");
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [form, setForm] = useState<RuleFormState>({ ...emptyForm });
  const [newConditionKey, setNewConditionKey] = useState("");
  const [newActionKey, setNewActionKey] = useState("");
  const isAdmin = user?.role === "admin";

  const { data: rulesData, isLoading } = useQuery<{ rules: unknown[] }>({
    queryKey: ["automation-rules"],
    queryFn: () => apiFetch<{ rules: unknown[] }>("/automation/rules"),
  });

  const { data: templatesData } = useQuery<{ templates: unknown[] }>({
    queryKey: ["automation-templates"],
    queryFn: () => apiFetch<{ templates: unknown[] }>("/automation/templates"),
  });

  const saveMutation = useMutation({
    mutationFn: (body: any) => {
      if (editorMode === "edit" && editingRuleId) {
        return apiFetch(`/automation/rules/${editingRuleId}`, { method: "PATCH", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
      }
      return apiFetch("/automation/rules", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } });
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["automation-rules"] }); closeEditor(); },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) =>
      apiFetch(`/automation/rules/${id}`, { method: "PATCH", body: JSON.stringify({ enabled }), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["automation-rules"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/automation/rules/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["automation-rules"] }),
  });

  const runMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ results?: { rule: string; affected?: number }[] }>("/automation/run", { method: "POST" }),
  });

  const rawRules = rulesData?.rules || [];
  const rules = [...rawRules].sort((a: any, b: any) => {
    const dateA = new Date(a.created_at || 0).getTime();
    const dateB = new Date(b.created_at || 0).getTime();
    return dateA - dateB;
  });
  const templates = templatesData?.templates || [];

  function closeEditor() {
    setShowEditor(false);
    setForm({ ...emptyForm });
    setEditorMode("create");
    setEditingRuleId(null);
    setNewConditionKey("");
    setNewActionKey("");
  }

  function openCreateFromTemplate(tmpl: any) {
    setForm({
      name: tmpl.name,
      description: tmpl.description || "",
      trigger_type: tmpl.trigger_type,
      conditions: tmpl.conditions || {},
      actions: tmpl.actions || {},
    });
    setEditorMode("create");
    setEditingRuleId(null);
    setShowEditor(true);
  }

  function openCreateBlank() {
    setForm({ ...emptyForm });
    setEditorMode("create");
    setEditingRuleId(null);
    setShowEditor(true);
  }

  function openEditRule(rule: any) {
    setForm({
      name: rule.name,
      description: rule.description || "",
      trigger_type: rule.trigger_type,
      conditions: rule.conditions || {},
      actions: rule.actions || {},
    });
    setEditorMode("edit");
    setEditingRuleId(rule.id);
    setShowEditor(true);
  }

  function addCondition() {
    if (!newConditionKey || newConditionKey in form.conditions) return;
    const field = conditionFields[newConditionKey];
    const defaultVal = field?.type === "number" ? 0 : field?.options?.[0]?.value || "";
    setForm(prev => ({ ...prev, conditions: { ...prev.conditions, [newConditionKey]: defaultVal } }));
    setNewConditionKey("");
  }

  function removeCondition(key: string) {
    setForm(prev => {
      const { [key]: _, ...rest } = prev.conditions;
      return { ...prev, conditions: rest };
    });
  }

  function updateCondition(key: string, value: string | number) {
    setForm(prev => ({ ...prev, conditions: { ...prev.conditions, [key]: value } }));
  }

  function addAction() {
    if (!newActionKey || newActionKey in form.actions) return;
    const field = actionFields[newActionKey];
    const defaultVal = field?.type === "none" ? true : field?.options?.[0]?.value || "";
    setForm(prev => ({ ...prev, actions: { ...prev.actions, [newActionKey]: defaultVal } }));
    setNewActionKey("");
  }

  function removeAction(key: string) {
    setForm(prev => {
      const { [key]: _, ...rest } = prev.actions;
      return { ...prev, actions: rest };
    });
  }

  function updateAction(key: string, value: string | boolean) {
    setForm(prev => ({ ...prev, actions: { ...prev.actions, [key]: value } }));
  }

  function handleSave() {
    if (!form.name || !form.trigger_type) return;
    saveMutation.mutate({
      name: form.name,
      description: form.description,
      trigger_type: form.trigger_type,
      conditions: form.conditions,
      actions: form.actions,
    });
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-slate-800 dark:text-white flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl flex items-center justify-center">
              <Zap className="w-5 h-5 text-white" />
            </div>
            الأتمتة
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">قواعد تشغيل تلقائية — لو كذا → افعل كذا</p>
        </div>
        <div className="flex gap-2">
          {isAdmin && (
            <>
              <button
                onClick={() => runMutation.mutate()}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 text-sm shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all"
              >
                <Play className="w-4 h-4" />
                تشغيل الآن
              </button>
              <button
                onClick={openCreateBlank}
                className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all text-sm"
              >
                <Plus className="w-4 h-4" />
                قاعدة مخصصة
              </button>
            </>
          )}
        </div>
      </div>

      {runMutation.isSuccess && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl p-4 text-green-700 dark:text-green-300 text-sm font-bold">
          تم تشغيل الأتمتة بنجاح — {JSON.stringify(runMutation.data?.results?.map((r: any) => `${r.rule}: ${r.affected || 0}`))}
        </motion.div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {rules.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">القواعد النشطة ({rules.length})</h2>
              {rules.map((rule: any) => {
                const Icon = triggerIcons[rule.trigger_type] || Zap;
                return (
                  <motion.div
                    key={rule.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${rule.enabled ? "bg-green-50 dark:bg-green-900/20" : "bg-slate-100 dark:bg-slate-700"}`}>
                          <Icon className={`w-5 h-5 ${rule.enabled ? "text-green-600 dark:text-green-400" : "text-slate-400"}`} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-slate-800 dark:text-white text-sm">{rule.name}</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            <span className="text-primary/80">{triggerLabels[rule.trigger_type] || rule.trigger_type}</span>
                            {rule.conditions && Object.keys(rule.conditions).length > 0 && (
                              <span className="mr-2 text-slate-400">
                                → {Object.entries(rule.conditions).map(([k, v]) => {
                                  const f = conditionFields[k];
                                  return f ? `${f.label}: ${v}` : `${k}: ${v}`;
                                }).join(" • ")}
                              </span>
                            )}
                          </p>
                          {rule.actions && Object.keys(rule.actions).length > 0 && (
                            <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5 truncate">
                              ← {Object.entries(rule.actions).map(([k, v]) => {
                                const f = actionFields[k];
                                return f ? (f.type === "none" ? f.label : `${f.label}: ${v}`) : `${k}: ${v}`;
                              }).join(" • ")}
                            </p>
                          )}
                        </div>
                      </div>
                      {isAdmin && (
                        <div className="flex items-center gap-2 flex-shrink-0 mr-2">
                          <button
                            onClick={() => openEditRule(rule)}
                            className="text-slate-400 hover:text-primary transition-colors"
                            title="تعديل"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => toggleMutation.mutate({ id: rule.id, enabled: !rule.enabled })}
                            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                          >
                            {rule.enabled ? <ToggleRight className="w-7 h-7 text-green-500" /> : <ToggleLeft className="w-7 h-7" />}
                          </button>
                          <button
                            onClick={() => deleteMutation.mutate(rule.id)}
                            className="text-slate-400 hover:text-red-500 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}

          {isAdmin && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">{rules.length > 0 ? "إضافة من القوالب" : "ابدأ بقالب جاهز"}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {templates.map((tmpl: any) => {
                  const Icon = triggerIcons[tmpl.trigger_type] || Zap;
                  const alreadyExists = rules.some((r: any) => r.trigger_type === tmpl.trigger_type);
                  return (
                    <motion.div
                      key={tmpl.id}
                      whileHover={{ y: -2 }}
                      className={`bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm transition-all ${alreadyExists ? "opacity-50" : "cursor-pointer"}`}
                      onClick={() => !alreadyExists && openCreateFromTemplate(tmpl)}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-amber-50 dark:bg-amber-900/20 rounded-lg flex items-center justify-center flex-shrink-0">
                          <Icon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-slate-800 dark:text-white text-xs">{tmpl.name}</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{alreadyExists ? "مفعّلة" : tmpl.description}</p>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </div>
          )}

          {rules.length === 0 && !isAdmin && (
            <div className="text-center py-12 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
              <Zap className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-1">لا توجد قواعد أتمتة بعد</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">يمكن للمسؤول إعداد قواعد الأتمتة</p>
            </div>
          )}
        </>
      )}

      <AnimatePresence>
        {showEditor && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={closeEditor}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-6 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">
                  {editorMode === "edit" ? "تعديل القاعدة" : "إنشاء قاعدة أتمتة"}
                </h2>
                <button onClick={closeEditor} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-5 overflow-y-auto flex-1">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">اسم القاعدة</label>
                  <input
                    value={form.name}
                    onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                    placeholder="مثال: إغلاق التذاكر الخامدة"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">الوصف</label>
                  <input
                    value={form.description}
                    onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                    placeholder="وصف مختصر"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">المحفز (لو حدث كذا...)</label>
                  <div className="relative">
                    <select
                      value={form.trigger_type}
                      onChange={e => setForm(prev => ({ ...prev, trigger_type: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm appearance-none"
                    >
                      <option value="">اختر المحفز</option>
                      {Object.entries(triggerLabels).map(([key, label]) => (
                        <option key={key} value={key}>{label}</option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4 border border-blue-200 dark:border-blue-800">
                  <h3 className="text-sm font-bold text-blue-800 dark:text-blue-300 mb-3">الشروط (لو...)</h3>
                  {Object.entries(form.conditions).map(([key, value]) => {
                    const field = conditionFields[key];
                    if (!field) return (
                      <div key={key} className="flex items-center gap-2 mb-2">
                        <span className="text-xs text-slate-600 dark:text-slate-400 flex-1">{key}: {String(value)}</span>
                        <button onClick={() => removeCondition(key)} className="text-red-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    );
                    return (
                      <div key={key} className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 w-32 flex-shrink-0">{field.label}</span>
                        {field.type === "number" ? (
                          <input
                            type="number"
                            value={value as number}
                            onChange={e => updateCondition(key, parseInt(e.target.value) || 0)}
                            className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-xs"
                            min={0}
                          />
                        ) : field.type === "select" ? (
                          <select
                            value={value as string}
                            onChange={e => updateCondition(key, e.target.value)}
                            className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-xs"
                          >
                            {field.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        ) : (
                          <input
                            value={value as string}
                            onChange={e => updateCondition(key, e.target.value)}
                            className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-xs"
                          />
                        )}
                        <button onClick={() => removeCondition(key)} className="text-red-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-2 mt-2">
                    <select
                      value={newConditionKey}
                      onChange={e => setNewConditionKey(e.target.value)}
                      className="flex-1 px-2 py-1 rounded border border-blue-200 dark:border-blue-700 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs"
                    >
                      <option value="">+ إضافة شرط</option>
                      {Object.entries(conditionFields)
                        .filter(([k]) => !(k in form.conditions))
                        .map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
                    </select>
                    {newConditionKey && (
                      <button onClick={addCondition} className="px-2 py-1 bg-blue-500 text-white rounded text-xs font-bold">أضف</button>
                    )}
                  </div>
                </div>

                <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4 border border-amber-200 dark:border-amber-800">
                  <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300 mb-3">الإجراءات (... افعل كذا)</h3>
                  {Object.entries(form.actions).map(([key, value]) => {
                    const field = actionFields[key];
                    if (!field) return (
                      <div key={key} className="flex items-center gap-2 mb-2">
                        <span className="text-xs text-slate-600 dark:text-slate-400 flex-1">{key}: {String(value)}</span>
                        <button onClick={() => removeAction(key)} className="text-red-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    );
                    return (
                      <div key={key} className="flex items-center gap-2 mb-2">
                        <span className="text-xs font-medium text-slate-700 dark:text-slate-300 w-32 flex-shrink-0">{field.label}</span>
                        {field.type === "select" ? (
                          <select
                            value={value as string}
                            onChange={e => updateAction(key, e.target.value)}
                            className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-xs"
                          >
                            {field.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        ) : field.type === "text" ? (
                          <input
                            value={value as string}
                            onChange={e => updateAction(key, e.target.value)}
                            className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-xs"
                            placeholder="نص الإجراء"
                          />
                        ) : (
                          <span className="text-xs text-green-600 dark:text-green-400 font-bold">مفعّل</span>
                        )}
                        <button onClick={() => removeAction(key)} className="text-red-400 hover:text-red-600"><X className="w-3.5 h-3.5" /></button>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-2 mt-2">
                    <select
                      value={newActionKey}
                      onChange={e => setNewActionKey(e.target.value)}
                      className="flex-1 px-2 py-1 rounded border border-amber-200 dark:border-amber-700 bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs"
                    >
                      <option value="">+ إضافة إجراء</option>
                      {Object.entries(actionFields)
                        .filter(([k]) => !(k in form.actions))
                        .map(([k, f]) => <option key={k} value={k}>{f.label}</option>)}
                    </select>
                    {newActionKey && (
                      <button onClick={addAction} className="px-2 py-1 bg-amber-500 text-white rounded text-xs font-bold">أضف</button>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-slate-200 dark:border-slate-700 flex gap-2 justify-end">
                <button
                  onClick={closeEditor}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 transition-all"
                >
                  إلغاء
                </button>
                <button
                  onClick={handleSave}
                  disabled={saveMutation.isPending || !form.name || !form.trigger_type}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-primary to-[#FF7A52] shadow-lg hover:shadow-primary/40 transition-all disabled:opacity-50"
                >
                  {saveMutation.isPending ? "جارٍ الحفظ..." : editorMode === "edit" ? "حفظ التعديلات" : "إنشاء القاعدة"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
