import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { apiFetch } from "@/lib/api";
import { motion, AnimatePresence } from "framer-motion";
import { Zap, Plus, Trash2, ToggleLeft, ToggleRight, ChevronDown, ChevronUp, Play, AlertTriangle, Clock, Mail, UserCheck, RefreshCw, ShieldAlert, Timer } from "lucide-react";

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
  escalation: ShieldAlert,
  round_robin: UserCheck,
  customer_reply_after_close: RefreshCw,
  new_customer: Mail,
};

export default function Automation() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [editRule, setEditRule] = useState<any>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<any>(null);
  const isAdmin = user?.role === "admin";

  const { data: rulesData, isLoading } = useQuery({
    queryKey: ["automation-rules"],
    queryFn: () => apiFetch("/automation/rules"),
  });

  const { data: templatesData } = useQuery({
    queryKey: ["automation-templates"],
    queryFn: () => apiFetch("/automation/templates"),
  });

  const createMutation = useMutation({
    mutationFn: (body: any) => apiFetch("/automation/rules", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["automation-rules"] }); setShowCreate(false); setSelectedTemplate(null); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, ...body }: any) => apiFetch(`/automation/rules/${id}`, { method: "PATCH", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["automation-rules"] }); setEditRule(null); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiFetch(`/automation/rules/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["automation-rules"] }),
  });

  const runMutation = useMutation({
    mutationFn: () => apiFetch("/automation/run", { method: "POST" }),
  });

  const rules = rulesData?.rules || [];
  const templates = templatesData?.templates || [];

  function handleCreateFromTemplate(tmpl: any) {
    setSelectedTemplate(tmpl);
    setShowCreate(true);
  }

  function handleSubmitCreate() {
    if (!selectedTemplate) return;
    createMutation.mutate({
      name: selectedTemplate.name,
      description: selectedTemplate.description,
      trigger_type: selectedTemplate.trigger_type,
      conditions: selectedTemplate.conditions,
      actions: selectedTemplate.actions,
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
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">قواعد تشغيل تلقائية للنظام</p>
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
                onClick={() => setShowCreate(true)}
                className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all text-sm"
              >
                <Plus className="w-4 h-4" />
                إضافة قاعدة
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
      ) : rules.length === 0 ? (
        <div className="space-y-6">
          <div className="text-center py-12 bg-white dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-700">
            <Zap className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
            <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-1">لا توجد قواعد أتمتة بعد</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">ابدأ بإضافة قاعدة من القوالب الجاهزة</p>
          </div>

          <h2 className="text-lg font-bold text-slate-800 dark:text-white">قوالب جاهزة</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {templates.map((tmpl: any) => {
              const Icon = triggerIcons[tmpl.trigger_type] || Zap;
              return (
                <motion.div
                  key={tmpl.id}
                  whileHover={{ y: -2 }}
                  className="bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm cursor-pointer hover:border-primary/50 transition-all"
                  onClick={() => isAdmin && handleCreateFromTemplate(tmpl)}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-amber-50 dark:bg-amber-900/20 rounded-lg flex items-center justify-center flex-shrink-0">
                      <Icon className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 dark:text-white text-sm">{tmpl.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{tmpl.description}</p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </div>
      ) : (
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
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${rule.enabled ? "bg-green-50 dark:bg-green-900/20" : "bg-slate-100 dark:bg-slate-700"}`}>
                      <Icon className={`w-5 h-5 ${rule.enabled ? "text-green-600 dark:text-green-400" : "text-slate-400"}`} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-800 dark:text-white text-sm">{rule.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {triggerLabels[rule.trigger_type] || rule.trigger_type}
                        {rule.conditions && Object.keys(rule.conditions).length > 0 && (
                          <span className="text-primary mr-2">
                            {rule.conditions.days_idle && `• ${rule.conditions.days_idle} أيام`}
                            {rule.conditions.hours_idle && `• ${rule.conditions.hours_idle} ساعات`}
                            {rule.conditions.hours_no_response && `• ${rule.conditions.hours_no_response} ساعات`}
                            {rule.conditions.warning_percent && `• ${rule.conditions.warning_percent}%`}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => updateMutation.mutate({ id: rule.id, enabled: !rule.enabled })}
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

          {isAdmin && (
            <>
              <h2 className="text-lg font-bold text-slate-800 dark:text-white mt-8">إضافة قواعد جديدة</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {templates.map((tmpl: any) => {
                  const Icon = triggerIcons[tmpl.trigger_type] || Zap;
                  const alreadyExists = rules.some((r: any) => r.trigger_type === tmpl.trigger_type);
                  return (
                    <div
                      key={tmpl.id}
                      className={`bg-white dark:bg-slate-800/50 rounded-xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm ${alreadyExists ? "opacity-50" : "cursor-pointer hover:border-primary/50"} transition-all`}
                      onClick={() => !alreadyExists && handleCreateFromTemplate(tmpl)}
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                        <div>
                          <h3 className="font-bold text-slate-800 dark:text-white text-xs">{tmpl.name}</h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400">{alreadyExists ? "مفعّلة" : tmpl.description}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      <AnimatePresence>
        {showCreate && selectedTemplate && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center"
            onClick={() => setShowCreate(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-800 rounded-2xl p-6 w-full max-w-md shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <h2 className="text-lg font-bold text-slate-800 dark:text-white mb-4">إضافة قاعدة أتمتة</h2>
              <div className="space-y-4">
                <div className="bg-slate-50 dark:bg-slate-700/50 rounded-xl p-4">
                  <h3 className="font-bold text-sm text-slate-800 dark:text-white">{selectedTemplate.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{selectedTemplate.description}</p>
                </div>
                <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4 border border-amber-200 dark:border-amber-800">
                  <p className="text-xs text-amber-700 dark:text-amber-300 font-bold">المحفز: {triggerLabels[selectedTemplate.trigger_type]}</p>
                  {selectedTemplate.conditions && Object.entries(selectedTemplate.conditions).map(([key, val]: [string, any]) => (
                    <p key={key} className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                      {key === "days_idle" ? `أيام بدون رد: ${val}` :
                       key === "hours_idle" ? `ساعات بدون تحديث: ${val}` :
                       key === "hours_no_response" ? `ساعات بدون رد: ${val}` :
                       key === "warning_percent" ? `نسبة التحذير: ${val}%` :
                       key === "priority" ? `الأولوية: ${val}` :
                       `${key}: ${val}`}
                    </p>
                  ))}
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => { setShowCreate(false); setSelectedTemplate(null); }}
                    className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 transition-all"
                  >
                    إلغاء
                  </button>
                  <button
                    onClick={handleSubmitCreate}
                    disabled={createMutation.isPending}
                    className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-primary to-[#FF7A52] shadow-lg hover:shadow-primary/40 transition-all disabled:opacity-50"
                  >
                    {createMutation.isPending ? "جارٍ الإضافة..." : "تفعيل القاعدة"}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
