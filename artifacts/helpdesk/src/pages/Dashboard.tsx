import React, { useState, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import { useGetDashboardStats, useListTickets, getGetDashboardStatsQueryKey } from "@workspace/api-client-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  Clock, CheckCircle2, AlertCircle, RefreshCw, Settings2,
  X, Eye, EyeOff, GripVertical, ChevronUp, ChevronDown
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip,
  ResponsiveContainer, Cell, PieChart, Pie, AreaChart, Area, CartesianGrid
} from "recharts";
import { formatRelativeTime, getStatusColor, getStatusLabel } from "@/lib/utils";
import { Link } from "wouter";
import { apiFetch } from "@/lib/api";

type WidgetId = "kpis" | "dept-chart" | "status-pie" | "recent-tickets" | "trends" | "backlog" | "spike" | "sla-compliance";

interface WidgetDef {
  id: WidgetId;
  label: string;
  description: string;
  defaultVisible: boolean;
  span?: number;
}

const ALL_WIDGETS: WidgetDef[] = [
  { id: "kpis", label: "المؤشرات الأساسية", description: "التذاكر المفتوحة، قيد المعالجة، المغلقة، المتأخرة", defaultVisible: true },
  { id: "spike", label: "تنبيه الارتفاع", description: "إشعار عند ارتفاع غير طبيعي في التذاكر", defaultVisible: true },
  { id: "dept-chart", label: "التذاكر حسب القسم", description: "رسم بياني للتوزيع على الأقسام", defaultVisible: true, span: 2 },
  { id: "status-pie", label: "حالة التذاكر", description: "رسم دائري لحالات التذاكر", defaultVisible: true },
  { id: "trends", label: "حجم التذاكر اليومي", description: "اتجاه التذاكر الواردة والمحلولة", defaultVisible: true, span: 2 },
  { id: "backlog", label: "التذاكر المتراكمة", description: "عمر التذاكر المفتوحة", defaultVisible: true },
  { id: "sla-compliance", label: "التزام SLA", description: "نسبة الالتزام بمستوى الخدمة حسب القسم", defaultVisible: true },
  { id: "recent-tickets", label: "أحدث التذاكر", description: "آخر التذاكر المضافة", defaultVisible: true, span: 3 },
];

const DEFAULT_ORDER = ALL_WIDGETS.filter(w => w.defaultVisible).map(w => w.id);

export default function Dashboard() {
  const { data: stats, isLoading, refetch } = useGetDashboardStats({
    query: { queryKey: getGetDashboardStatsQueryKey(), refetchInterval: 60000 },
  });
  const { data: ticketsData } = useListTickets({ limit: 5 });
  const queryClient = useQueryClient();

  const [showConfig, setShowConfig] = useState(false);
  const [localWidgets, setLocalWidgets] = useState<WidgetId[]>(DEFAULT_ORDER);
  const [configDirty, setConfigDirty] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const { data: dashConfig } = useQuery({
    queryKey: ["dashboard-config"],
    queryFn: () => apiFetch<{ widgets: WidgetId[] | null }>("/dashboard/config"),
  });

  const saveMutation = useMutation({
    mutationFn: (widgets: WidgetId[]) =>
      apiFetch("/dashboard/config", {
        method: "PUT",
        body: JSON.stringify({ widgets }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["dashboard-config"] });
      setConfigDirty(false);
    },
  });

  useEffect(() => {
    if (dashConfig?.widgets && Array.isArray(dashConfig.widgets)) {
      setLocalWidgets(dashConfig.widgets as WidgetId[]);
    }
  }, [dashConfig]);

  const { data: trends } = useQuery({
    queryKey: ["dash-trends"],
    queryFn: () => {
      const d = new Date();
      d.setDate(d.getDate() - 14);
      return apiFetch<any>(`/reports/trends?date_from=${d.toISOString().split("T")[0]}`);
    },
    enabled: localWidgets.includes("trends"),
  });

  const { data: backlog } = useQuery({
    queryKey: ["dash-backlog"],
    queryFn: () => apiFetch<any>("/reports/backlog"),
    enabled: localWidgets.includes("backlog"),
  });

  const { data: spike } = useQuery({
    queryKey: ["dash-spike"],
    queryFn: () => apiFetch<any>("/reports/spike-check"),
    enabled: localWidgets.includes("spike"),
  });

  const { data: slaData } = useQuery({
    queryKey: ["dash-sla"],
    queryFn: () => apiFetch<{ by_department: { name: string; total: number; met: number; breached: number }[] }>("/reports/sla"),
    enabled: localWidgets.includes("sla-compliance"),
  });

  const toggleWidget = useCallback((id: WidgetId) => {
    setLocalWidgets(prev => {
      const next = prev.includes(id) ? prev.filter(w => w !== id) : [...prev, id];
      setConfigDirty(true);
      return next;
    });
  }, []);

  const moveWidget = useCallback((id: WidgetId, direction: "up" | "down") => {
    setLocalWidgets(prev => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      if (direction === "up" && idx === 0) return prev;
      if (direction === "down" && idx === prev.length - 1) return prev;
      const next = [...prev];
      const swapIdx = direction === "up" ? idx - 1 : idx + 1;
      [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
      setConfigDirty(true);
      return next;
    });
  }, []);

  const handleSaveConfig = useCallback(() => {
    saveMutation.mutate(localWidgets);
    setShowConfig(false);
  }, [localWidgets, saveMutation]);

  const handleResetConfig = useCallback(() => {
    setLocalWidgets(DEFAULT_ORDER);
    setConfigDirty(true);
  }, []);

  const pieColors = ['#E85C36', '#2563EB', '#10B981', '#F59E0B', '#8B5CF6'];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  const kpis = [
    { label: "المفتوحة", value: stats?.open_tickets || 0, icon: AlertCircle, color: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400" },
    { label: "قيد المعالجة", value: stats?.in_progress_tickets || 0, icon: Clock, color: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" },
    { label: "المغلقة", value: stats?.closed_tickets || 0, icon: CheckCircle2, color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" },
    { label: "المتأخرة", value: stats?.overdue_tickets || 0, icon: AlertCircle, color: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400" },
  ];

  const renderWidget = (widgetId: WidgetId) => {
    switch (widgetId) {
      case "spike":
        if (!spike?.is_spike) return null;
        return (
          <motion.div
            key="spike"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-2xl p-4 flex items-center gap-3 lg:col-span-3"
          >
            <div className="p-2 bg-red-100 dark:bg-red-500/20 rounded-xl">
              <AlertCircle className="w-5 h-5 text-red-600" />
            </div>
            <div>
              <p className="font-bold text-red-800 dark:text-red-300 text-sm">ارتفاع غير طبيعي في التذاكر</p>
              <p className="text-xs text-red-600">اليوم: {spike.today_count} | المتوسط: {spike.avg_daily}</p>
            </div>
          </motion.div>
        );

      case "kpis":
        return (
          <div key="kpis" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:col-span-3">
            {kpis.map((kpi, i) => (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                key={i}
                className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-100 dark:border-slate-700 shadow-sm relative overflow-hidden group transition-colors"
              >
                <div className="flex items-start justify-between relative z-10">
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
        );

      case "dept-chart":
        return (
          <motion.div
            key="dept-chart"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 }}
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm lg:col-span-2 flex flex-col"
          >
            <h3 className="text-base font-bold text-slate-800 dark:text-white mb-6">التذاكر حسب القسم</h3>
            <div className="flex-1 w-full min-h-[300px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats?.tickets_by_department || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis dataKey="department" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} />
                  <RechartsTooltip cursor={{ fill: 'transparent' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: 'var(--color-card)', color: 'var(--color-card-foreground)' }} />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {stats?.tickets_by_department?.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={pieColors[index % pieColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        );

      case "status-pie":
        return (
          <motion.div
            key="status-pie"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.4 }}
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col"
          >
            <h3 className="text-base font-bold text-slate-800 dark:text-white mb-2">حالة التذاكر</h3>
            <div className="flex-1 flex flex-col min-h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={stats?.tickets_by_status || []} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="count" nameKey="status" stroke="none">
                    {stats?.tickets_by_status?.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={pieColors[index % pieColors.length]} />
                    ))}
                  </Pie>
                  <RechartsTooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: 'var(--color-card)', color: 'var(--color-card-foreground)' }} />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-3 mt-4">
                {stats?.tickets_by_status?.map((entry, index) => (
                  <div key={entry.status} className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pieColors[index % pieColors.length] }} />
                    {getStatusLabel(entry.status)}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        );

      case "trends":
        return (
          <motion.div
            key="trends"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm lg:col-span-2 flex flex-col"
          >
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-base font-bold text-slate-800 dark:text-white">اتجاه التذاكر (١٤ يوم)</h3>
              <div className="flex items-center gap-3 text-xs font-bold">
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#E85C36]" /> واردة</div>
                <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500" /> محلولة</div>
              </div>
            </div>
            <div className="flex-1 w-full min-h-[250px]" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trends?.trends || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dCr" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#E85C36" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#E85C36" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="dRs" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.5} />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(v: string) => v?.slice(5)} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                  <RechartsTooltip contentStyle={{ borderRadius: "12px", border: "none", fontFamily: "Tajawal", backgroundColor: 'var(--color-card)', color: 'var(--color-card-foreground)' }} />
                  <Area type="monotone" dataKey="created" name="واردة" stroke="#E85C36" strokeWidth={2.5} fillOpacity={1} fill="url(#dCr)" />
                  <Area type="monotone" dataKey="resolved" name="محلولة" stroke="#10B981" strokeWidth={2.5} fillOpacity={1} fill="url(#dRs)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </motion.div>
        );

      case "backlog":
        return (
          <motion.div
            key="backlog"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col"
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-slate-800 dark:text-white">المتراكمة</h3>
              <span className="text-2xl font-black text-primary">{backlog?.total_backlog || 0}</span>
            </div>
            <div className="flex-1 space-y-3">
              {(backlog?.by_age || []).map((b: any, i: number) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-500 w-28 text-end">{b.age_bucket}</span>
                  <div className="flex-1 h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${backlog?.total_backlog ? (b.ticket_count / backlog.total_backlog) * 100 : 0}%`,
                        backgroundColor: ["#10B981", "#F59E0B", "#E85C36", "#DC2626"][i] || "#94a3b8",
                      }}
                    />
                  </div>
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-200 w-8">{b.ticket_count}</span>
                </div>
              ))}
              {!backlog?.by_age?.length && <p className="text-xs text-slate-400 text-center py-4">لا توجد تذاكر متراكمة</p>}
            </div>
          </motion.div>
        );

      case "sla-compliance": {
        const slaDepts = slaData?.by_department || [];
        const slaTotal = slaDepts.reduce((s, d) => s + d.total, 0);
        const slaMet = slaDepts.reduce((s, d) => s + d.met, 0);
        const slaRate = slaTotal > 0 ? Math.round((slaMet / slaTotal) * 100) : 0;
        return (
          <motion.div
            key="sla-compliance"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col"
          >
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-base font-bold text-slate-800 dark:text-white">التزام SLA</h3>
              <span className={`text-2xl font-black ${slaRate >= 80 ? "text-emerald-500" : slaRate >= 50 ? "text-amber-500" : "text-red-500"}`}>{slaRate}%</span>
            </div>
            <div className="flex-1 space-y-3">
              {slaDepts.map((d, i) => {
                const rate = d.total > 0 ? Math.round((d.met / d.total) * 100) : 0;
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs font-bold text-slate-500 w-24 text-end truncate">{d.name}</span>
                    <div className="flex-1 h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all" style={{ width: `${rate}%`, backgroundColor: rate >= 80 ? "#10B981" : rate >= 50 ? "#F59E0B" : "#DC2626" }} />
                    </div>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 w-12 text-end">{d.met}/{d.total}</span>
                  </div>
                );
              })}
              {!slaDepts.length && <p className="text-xs text-slate-400 text-center py-4">لا توجد بيانات SLA بعد</p>}
            </div>
          </motion.div>
        );
      }

      case "recent-tickets":
        return (
          <motion.div
            key="recent-tickets"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm lg:col-span-3"
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-base font-bold text-slate-800 dark:text-white">أحدث التذاكر</h3>
              <Link href="/tickets" className="text-sm font-bold text-primary hover:underline">عرض الكل</Link>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="text-slate-500 text-xs font-bold uppercase border-b border-slate-100 dark:border-slate-700">
                  <tr>
                    <th className="py-3 text-start">الرقم</th>
                    <th className="py-3 text-start">العميل</th>
                    <th className="py-3 text-start">الموضوع</th>
                    <th className="py-3 text-start">الحالة</th>
                    <th className="py-3 text-start">الوقت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                  {ticketsData?.tickets?.slice(0, 5).map(ticket => (
                    <tr key={ticket.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors">
                      <td className="py-3 font-mono font-bold text-slate-900 dark:text-white">#{ticket.ticket_number || ticket.id}</td>
                      <td className="py-3 font-medium text-slate-700 dark:text-slate-300">{ticket.customer_name}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-400 truncate max-w-[200px]">{ticket.subject}</td>
                      <td className="py-3">
                        <span className={`text-[10px] font-bold px-2 py-1 rounded-md border ${getStatusColor(ticket.status)}`}>
                          {getStatusLabel(ticket.status)}
                        </span>
                      </td>
                      <td className="py-3 text-slate-500 text-xs">{formatRelativeTime(ticket.created_at)}</td>
                    </tr>
                  ))}
                  {!ticketsData?.tickets?.length && (
                    <tr><td colSpan={5} className="py-8 text-center text-slate-500">لا توجد تذاكر حديثة</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </motion.div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">نظرة عامة</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">متابعة أداء الدعم الفني بشكل حي</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowConfig(true)}
            className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm hover:shadow-md transition-all text-slate-600 dark:text-slate-300"
            title="تخصيص لوحة المعلومات"
          >
            <Settings2 className="w-5 h-5" />
          </button>
          <button
            onClick={async () => {
              setIsRefreshing(true);
              try {
                await refetch();
              } finally {
                setIsRefreshing(false);
              }
            }}
            disabled={isRefreshing}
            className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm hover:shadow-md transition-all text-slate-600 dark:text-slate-300 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-5 h-5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {localWidgets.map(wId => renderWidget(wId))}
      </div>

      {showConfig && createPortal(
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[99]"
            onClick={() => setShowConfig(false)}
          />
          <motion.div
            initial={{ opacity: 0, x: -300 }}
            animate={{ opacity: 1, x: 0 }}
            className="fixed top-0 start-0 h-full w-[380px] max-w-[90vw] bg-white dark:bg-slate-800 z-[100] shadow-2xl flex flex-col"
          >
            <div className="p-5 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">تخصيص لوحة المعلومات</h3>
              <button onClick={() => setShowConfig(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-2">
              <p className="text-xs font-bold text-slate-400 uppercase mb-2">الترتيب والعرض</p>
              {[...localWidgets.map(id => ALL_WIDGETS.find(w => w.id === id)!), ...ALL_WIDGETS.filter(w => !localWidgets.includes(w.id))].map((w, idx) => {
                const visible = localWidgets.includes(w.id);
                const visibleIdx = visible ? localWidgets.indexOf(w.id) : -1;
                return (
                  <div
                    key={w.id}
                    className={`p-3 rounded-xl border transition-all ${visible
                      ? "border-primary/30 bg-primary/5"
                      : "border-slate-200 dark:border-slate-700"
                      }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {visible && <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />}
                        <button
                          onClick={() => toggleWidget(w.id)}
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${visible ? "bg-primary/10 text-primary" : "bg-slate-100 dark:bg-slate-700 text-slate-400"}`}
                        >
                          {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        </button>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-800 dark:text-white truncate">{w.label}</p>
                          <p className="text-[11px] text-slate-500 truncate">{w.description}</p>
                        </div>
                      </div>
                      {visible && (
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            onClick={() => moveWidget(w.id, "up")}
                            disabled={visibleIdx === 0}
                            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors"
                          >
                            <ChevronUp className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                          <button
                            onClick={() => moveWidget(w.id, "down")}
                            disabled={visibleIdx === localWidgets.length - 1}
                            className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-600 disabled:opacity-30 transition-colors"
                          >
                            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="p-4 border-t border-slate-200 dark:border-slate-700 flex gap-2">
              <button
                onClick={handleResetConfig}
                className="flex-1 px-4 py-2.5 text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
              >
                إعادة تعيين
              </button>
              <button
                onClick={handleSaveConfig}
                className="flex-1 px-4 py-2.5 text-sm font-bold text-white bg-primary rounded-xl hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
              >
                حفظ التخصيص
              </button>
            </div>
          </motion.div>
        </>,
        document.body
      )}
    </div>
  );
}
