import React from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { BarChart3, Cpu, Zap, Bot, TrendingUp, Activity } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, LineChart, Line, CartesianGrid } from "recharts";
import { apiFetch } from "@/lib/api";

interface AiDashboardStats {
  total_requests?: number;
  auto_reply_count?: number;
  automation_rate?: number;
  by_provider?: { provider: string; total: number }[];
  by_task?: { task_type: string; total: string; total_input_tokens?: string; total_output_tokens?: string }[];
  recent_usage?: { date?: string; total: number; total_tokens: number }[];
}

const TASK_LABELS: Record<string, string> = {
  classify: "التصنيف",
  suggest_reply: "اقتراح رد",
  summarize: "التلخيص",
  sentiment: "المشاعر",
  improve_text: "تحسين الصياغة",
  translate: "الترجمة",
  detect_duplicates: "كشف التكرار",
  detect_escalation: "كشف التصعيد",
  copilot: "المساعد سند",
  image_analysis: "تحليل الصور",
  auto_reply: "الرد التلقائي",
};

const COLORS = ["#E85C36", "#2563EB", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#14B8A6", "#F97316"];

export default function AIDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["ai-dashboard"],
    queryFn: () => apiFetch("/ai/dashboard/stats"),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  const kpis = [
    { label: "إجمالي الطلبات", value: data?.total_requests || 0, icon: Activity, color: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400" },
    { label: "ردود تلقائية", value: data?.auto_reply_count || 0, icon: Bot, color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" },
    { label: "نسبة الأتمتة", value: `${data?.automation_rate || 0}%`, icon: Zap, color: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" },
    { label: "مزودين نشطين", value: data?.by_provider?.length || 0, icon: Cpu, color: "bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-400" },
  ];

  const taskData = (data?.by_task || []).map((t: any) => ({
    name: TASK_LABELS[t.task_type] || t.task_type,
    count: Number(t.total),
    tokens: Number(t.total_input_tokens) + Number(t.total_output_tokens),
  }));

  const providerData = (data?.by_provider || []).map((p: any) => ({
    name: p.provider === "gemini" ? "Gemini" : p.provider === "claude" ? "Claude" : "DeepSeek",
    value: Number(p.total),
  }));

  const usageData = (data?.recent_usage || []).map((u: any) => ({
    date: u.date?.split("-").slice(1).join("/") || "",
    requests: Number(u.total),
    tokens: Number(u.total_tokens),
  }));

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-[#FF7A52] flex items-center justify-center">
          <TrendingUp className="w-5 h-5 text-white" />
        </div>
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">لوحة تتبع الذكاء الاصطناعي</h2>
          <p className="text-slate-500 text-sm font-medium">متابعة استخدام وأداء سند</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            key={i}
            className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-100 dark:border-slate-700 shadow-sm"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">{kpi.label}</p>
                <h3 className="text-3xl font-black text-slate-800 dark:text-white">{kpi.value}</h3>
              </div>
              <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${kpi.color}`}>
                <kpi.icon className="w-6 h-6" />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
          className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-6"
        >
          <h3 className="font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" />
            الاستخدام حسب المهمة
          </h3>
          {taskData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={taskData} layout="vertical">
                <XAxis type="number" tick={{ fill: "#94a3b8", fontSize: 12 }} />
                <YAxis dataKey="name" type="category" width={100} tick={{ fill: "#94a3b8", fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1e293b", border: "none", borderRadius: "12px", color: "#fff", fontSize: 12 }}
                />
                <Bar dataKey="count" fill="#E85C36" radius={[0, 8, 8, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-slate-400 text-sm">لا توجد بيانات بعد</div>
          )}
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
          className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-6"
        >
          <h3 className="font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
            <Cpu className="w-5 h-5 text-primary" />
            التوزيع حسب المزود
          </h3>
          {providerData.length > 0 ? (
            <div className="flex items-center justify-center">
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={providerData} cx="50%" cy="50%" outerRadius={100} innerRadius={60} paddingAngle={5} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                    {providerData.map((_: any, i: number) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: "#1e293b", border: "none", borderRadius: "12px", color: "#fff", fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-[300px] flex items-center justify-center text-slate-400 text-sm">لا توجد بيانات بعد</div>
          )}
        </motion.div>
      </div>

      {usageData.length > 0 && (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
          className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-6"
        >
          <h3 className="font-bold text-slate-800 dark:text-white mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-primary" />
            الاستخدام اليومي
          </h3>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={usageData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.3} />
              <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} />
              <Tooltip contentStyle={{ backgroundColor: "#1e293b", border: "none", borderRadius: "12px", color: "#fff", fontSize: 12 }} />
              <Line type="monotone" dataKey="requests" name="الطلبات" stroke="#E85C36" strokeWidth={2.5} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </motion.div>
      )}
    </div>
  );
}
