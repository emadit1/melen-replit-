import React, { useState, useMemo, useCallback, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  AreaChart, Area, CartesianGrid, Cell, LineChart, Line
} from "recharts";
import {
  Download, Calendar, Clock, Users, Target,
  AlertTriangle, BarChart3, Layers, Shield, ChevronDown,
  FileText, Flame, ArrowUpRight, ArrowDownRight, Minus, RefreshCw
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

type Tab = "overview" | "agents" | "departments" | "sla" | "heatmap";

const ALL_TABS: { id: Tab; label: string; icon: React.ElementType; roles: string[] }[] = [
  { id: "overview", label: "نظرة عامة", icon: BarChart3, roles: ["admin", "supervisor", "agent"] },
  { id: "agents", label: "أداء الوكلاء", icon: Users, roles: ["admin", "supervisor"] },
  { id: "departments", label: "الأقسام", icon: Layers, roles: ["admin", "supervisor"] },
  { id: "sla", label: "SLA", icon: Shield, roles: ["admin", "supervisor", "agent"] },
  { id: "heatmap", label: "خريطة الحرارة", icon: Flame, roles: ["admin", "supervisor", "agent"] },
];

const PRESETS = [
  { label: "٧ أيام", days: 7 },
  { label: "٣٠ يوم", days: 30 },
  { label: "٩٠ يوم", days: 90 },
];

const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];

const DAY_NAMES = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

function dateStr(d: Date) {
  return d.toISOString().split("T")[0];
}

function localDateStr(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function daysInMonth(year: number, month1to12: number) {
  return new Date(year, month1to12, 0).getDate();
}

function Card({ children, className = "", delay = 0 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className={`bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm ${className}`}
    >
      {children}
    </motion.div>
  );
}

function TrendBadge({ value, suffix = "%" }: { value: number; suffix?: string }) {
  if (value === 0) return <span className="text-xs font-bold text-slate-400 flex items-center gap-0.5"><Minus className="w-3 h-3" /> ثابت</span>;
  const positive = value > 0;
  return (
    <span className={`text-xs font-bold flex items-center gap-0.5 px-2 py-0.5 rounded-md ${positive ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" : "text-red-600 bg-red-50 dark:bg-red-500/10"}`}>
      {positive ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
      {Math.abs(value)}{suffix}
    </span>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const userRole = user?.role || "agent";
  const TABS = useMemo(() => ALL_TABS.filter(t => t.roles.includes(userRole)), [userRole]);
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [preset, setPreset] = useState(30);
  const [showPresets, setShowPresets] = useState(false);
  const [filterMode, setFilterMode] = useState<"preset" | "singleDay">("preset");

  const [pickYear, setPickYear] = useState(() => new Date().getFullYear());
  const [pickMonth, setPickMonth] = useState(() => new Date().getMonth() + 1);
  const [pickDay, setPickDay] = useState(() => new Date().getDate());

  useEffect(() => {
    const max = daysInMonth(pickYear, pickMonth);
    setPickDay((d) => (d > max ? max : d));
  }, [pickYear, pickMonth]);

  const presetDateFrom = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - preset);
    return dateStr(d);
  }, [preset]);
  const presetDateTo = useMemo(() => dateStr(new Date()), []);

  const presetPrevFrom = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - preset * 2);
    return dateStr(d);
  }, [preset]);

  const singleDayStr = useMemo(
    () => localDateStr(new Date(pickYear, pickMonth - 1, pickDay)),
    [pickYear, pickMonth, pickDay]
  );

  const prevSingleDayStr = useMemo(() => {
    const d = new Date(pickYear, pickMonth - 1, pickDay);
    d.setDate(d.getDate() - 1);
    return localDateStr(d);
  }, [pickYear, pickMonth, pickDay]);

  const dateFrom = filterMode === "singleDay" ? singleDayStr : presetDateFrom;
  const dateTo = filterMode === "singleDay" ? singleDayStr : presetDateTo;
  const prevFrom = filterMode === "singleDay" ? prevSingleDayStr : presetPrevFrom;
  const prevTo = filterMode === "singleDay" ? prevSingleDayStr : presetDateFrom;

  const qp = `date_from=${dateFrom}&date_to=${dateTo}`;

  const filterButtonLabel =
    filterMode === "singleDay"
      ? new Date(pickYear, pickMonth - 1, pickDay).toLocaleDateString("ar-SA-u-ca-gregory", {
          weekday: "short",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : `آخر ${PRESETS.find((p) => p.days === preset)?.label || `${preset} يوم`}`;

  const yearOptions = useMemo(() => {
    const y = new Date().getFullYear();
    return Array.from({ length: 9 }, (_, i) => y - 4 + i);
  }, []);

  const { data: overview, isLoading: loadingOverview } = useQuery({
    queryKey: ["reports-overview", qp],
    queryFn: () => apiFetch<any>(`/reports/overview?${qp}`),
  });

  const { data: comparison } = useQuery({
    queryKey: ["reports-comparison", dateFrom, dateTo, prevFrom, prevTo],
    queryFn: () => apiFetch<any>(`/reports/comparison?p1_from=${dateFrom}&p1_to=${dateTo}&p2_from=${prevFrom}&p2_to=${prevTo}`),
  });

  const { data: trends } = useQuery({
    queryKey: ["reports-trends", qp],
    queryFn: () => apiFetch<any>(`/reports/trends?${qp}`),
    enabled: activeTab === "overview",
  });

  const { data: agents } = useQuery({
    queryKey: ["reports-agents", qp],
    queryFn: () => apiFetch<any>(`/reports/agents?${qp}`),
    enabled: activeTab === "agents",
  });

  const { data: depts } = useQuery({
    queryKey: ["reports-depts", qp],
    queryFn: () => apiFetch<any>(`/reports/departments?${qp}`),
    enabled: activeTab === "departments",
  });

  const { data: sla } = useQuery({
    queryKey: ["reports-sla", qp],
    queryFn: () => apiFetch<any>(`/reports/sla?${qp}`),
    enabled: activeTab === "sla",
  });

  const { data: heatmap } = useQuery({
    queryKey: ["reports-heatmap", qp],
    queryFn: () => apiFetch<any>(`/reports/heatmap?${qp}`),
    enabled: activeTab === "heatmap",
  });

  const { data: reasons } = useQuery({
    queryKey: ["reports-reasons", qp],
    queryFn: () => apiFetch<any>(`/reports/ticket-reasons?${qp}`),
    enabled: activeTab === "overview",
  });

  const { data: backlog } = useQuery({
    queryKey: ["reports-backlog"],
    queryFn: () => apiFetch<any>("/reports/backlog"),
    enabled: activeTab === "overview",
  });

  const { data: forecast } = useQuery({
    queryKey: ["reports-forecast"],
    queryFn: () => apiFetch<any>("/reports/forecast"),
    enabled: activeTab === "overview",
  });

  const { data: spike } = useQuery({
    queryKey: ["reports-spike"],
    queryFn: () => apiFetch<any>("/reports/spike-check"),
  });

  const handleExport = useCallback(async (type: string, format: string = "csv") => {
    try {
      const token = localStorage.getItem("auth_token");
      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      const response = await fetch(`${base}/api/reports/export?${qp}&type=${type}&format=${format}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error("Export failed");
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("json")) return;
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const ext = format === "xlsx" ? "xlsx" : "csv";
      a.download = `report_${type}_${dateFrom}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { }
  }, [qp, dateFrom]);

  const compChange = (key: string) => {
    if (!comparison) return 0;
    const p1 = comparison.period1?.[key] ?? 0;
    const p2 = comparison.period2?.[key] ?? 0;
    if (p2 === 0) return p1 > 0 ? 100 : 0;
    return Math.round(((p1 - p2) / p2) * 100);
  };

  const heatmapGrid = useMemo(() => {
    if (!heatmap?.heatmap) return [];
    const grid: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
    let maxVal = 0;
    for (const h of heatmap.heatmap) {
      const d = Number(h.day_of_week);
      const hr = Number(h.hour_of_day);
      grid[d][hr] = Number(h.ticket_count);
      if (grid[d][hr] > maxVal) maxVal = grid[d][hr];
    }
    return { grid, maxVal };
  }, [heatmap]);

  const pieColors = ["#E85C36", "#2563EB", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#14B8A6", "#6366F1"];

  if (loadingOverview) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-[1400px] mx-auto space-y-6">
      {spike?.is_spike && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-2xl p-4 flex items-center gap-3"
        >
          <div className="p-2 bg-red-100 dark:bg-red-500/20 rounded-xl">
            <AlertTriangle className="w-5 h-5 text-red-600" />
          </div>
          <div className="flex-1">
            <p className="font-bold text-red-800 dark:text-red-300 text-sm">ارتفاع غير طبيعي في التذاكر اليوم</p>
            <p className="text-xs text-red-600 dark:text-red-400">
              اليوم: {spike.today_count} تذكرة | المتوسط اليومي: {spike.avg_daily} تذكرة
            </p>
          </div>
        </motion.div>
      )}

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">التقارير والتحليلات</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">تحليلات شاملة لأداء خدمة العملاء</p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPresets(!showPresets)}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-xl font-bold flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all text-sm shadow-sm max-w-[min(100%,280px)]"
            >
              <Calendar className="w-4 h-4 shrink-0" />
              <span className="truncate">{filterButtonLabel}</span>
              <ChevronDown className="w-3 h-3 shrink-0" />
            </button>
            {showPresets && (
              <div className="absolute top-full mt-1 end-0 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-20 min-w-[min(100vw-2rem,300px)] max-w-[320px] overflow-hidden p-2 space-y-2">
                <p className="text-[10px] font-bold text-slate-400 px-2 pt-1">فترة زمنية</p>
                {PRESETS.map((p) => (
                  <button
                    key={p.days}
                    type="button"
                    onClick={() => {
                      setFilterMode("preset");
                      setPreset(p.days);
                      setShowPresets(false);
                    }}
                    className={`w-full px-3 py-2 text-sm font-bold text-start rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors ${filterMode === "preset" && preset === p.days ? "text-primary bg-primary/5" : "text-slate-600 dark:text-slate-300"}`}
                  >
                    آخر {p.label}
                  </button>
                ))}
                <div className="border-t border-slate-100 dark:border-slate-700 pt-2 mt-1">
                  <p className="text-[10px] font-bold text-slate-400 px-2 mb-2">يوم محدد</p>
                  <div className="grid grid-cols-3 gap-2 px-1 pb-1">
                    <select
                      value={pickYear}
                      onChange={(e) => {
                        setFilterMode("singleDay");
                        setPickYear(Number(e.target.value));
                      }}
                      className="w-full text-sm font-bold rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 py-2 px-1"
                      dir="ltr"
                    >
                      {yearOptions.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                    <select
                      value={pickMonth}
                      onChange={(e) => {
                        setFilterMode("singleDay");
                        setPickMonth(Number(e.target.value));
                      }}
                      className="w-full text-sm font-bold rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 py-2 px-1 col-span-2"
                    >
                      {MONTHS_AR.map((name, i) => (
                        <option key={i + 1} value={i + 1}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <label className="col-span-3 text-[10px] font-bold text-slate-500 px-0.5">اليوم</label>
                    <select
                      value={pickDay}
                      onChange={(e) => {
                        setFilterMode("singleDay");
                        setPickDay(Number(e.target.value));
                      }}
                      className="col-span-3 w-full text-sm font-bold rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 py-2 px-2"
                      dir="ltr"
                    >
                      {Array.from({ length: daysInMonth(pickYear, pickMonth) }, (_, i) => i + 1).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPresets(false)}
                    className="w-full mt-2 py-2 rounded-lg bg-primary/10 text-primary text-sm font-bold hover:bg-primary/15"
                  >
                    تطبيق ({singleDayStr})
                  </button>
                </div>
              </div>
            )}
          </div>
          {(userRole === "admin" || userRole === "supervisor") && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleExport("tickets", "csv")}
                className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 shadow-lg shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all text-xs"
              >
                <Download className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                onClick={() => handleExport("tickets", "xlsx")}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 text-xs shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all"
              >
                <FileText className="w-3.5 h-3.5" />
                Excel
              </button>
              <button
                onClick={() => handleExport("tickets", "pdf")}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 text-xs shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all"
              >
                <FileText className="w-3.5 h-3.5" />
                PDF
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-1 bg-slate-100 dark:bg-slate-800/50 p-1 rounded-xl overflow-x-auto">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all whitespace-nowrap ${activeTab === tab.id
              ? "bg-white dark:bg-slate-700 text-primary shadow-sm"
              : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
              }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === "overview" && (
          <motion.div key="overview" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
              {[
                { label: "إجمالي التذاكر", value: overview?.total_tickets, icon: FileText, color: "text-blue-500", bg: "bg-blue-500/10", cKey: "total" },
                { label: "متوسط وقت الرد الأول", value: `${overview?.avg_frt_minutes || 0} د`, icon: Clock, color: "text-amber-500", bg: "bg-amber-500/10", cKey: null },
                { label: "متوسط وقت الحل", value: `${overview?.avg_resolution_hours || 0} س`, icon: Target, color: "text-emerald-500", bg: "bg-emerald-500/10", cKey: null },
                { label: "امتثال SLA", value: `${overview?.sla_compliance || 0}%`, icon: Shield, color: "text-purple-500", bg: "bg-purple-500/10", cKey: "sla_compliance" },
                { label: "التذاكر المتراكمة", value: overview?.backlog_count, icon: Layers, color: "text-red-500", bg: "bg-red-500/10", cKey: null },
                { label: "معدل إعادة الفتح", value: `${overview?.reopen_rate || 0}%`, icon: RefreshCw, color: "text-indigo-500", bg: "bg-indigo-500/10", cKey: null },
              ].map((kpi, i) => (
                <Card key={i} delay={i * 0.05} className="p-5">
                  <div className="flex justify-between items-start mb-3">
                    <div className={`p-2.5 rounded-xl ${kpi.bg}`}>
                      <kpi.icon className={`w-4 h-4 ${kpi.color}`} />
                    </div>
                    {kpi.cKey && <TrendBadge value={compChange(kpi.cKey)} />}
                  </div>
                  <h3 className="text-2xl font-black text-slate-800 dark:text-white mb-1" dir="ltr">{kpi.value}</h3>
                  <p className="text-xs font-bold text-slate-500">{kpi.label}</p>
                </Card>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-2 p-6 flex flex-col" delay={0.15}>
                <div className="flex justify-between items-center mb-6">
                  <h3 className="text-base font-bold text-slate-800 dark:text-white">حجم التذاكر اليومي</h3>
                  <div className="flex items-center gap-4 text-xs font-bold">
                    <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#E85C36]" /> واردة</div>
                    <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500" /> محلولة</div>
                  </div>
                </div>
                <div className="flex-1 w-full min-h-[280px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trends?.trends || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="cTickets" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#E85C36" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#E85C36" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="cResolved" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border, #e2e8f0)" strokeOpacity={0.5} />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(v: string) => v?.slice(5)} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <Tooltip contentStyle={{ borderRadius: "12px", border: "none", boxShadow: "0 10px 25px -5px rgba(0,0,0,0.1)", fontFamily: "Tajawal" }} />
                      <Area type="monotone" dataKey="created" name="واردة" stroke="#E85C36" strokeWidth={2.5} fillOpacity={1} fill="url(#cTickets)" />
                      <Area type="monotone" dataKey="resolved" name="محلولة" stroke="#10B981" strokeWidth={2.5} fillOpacity={1} fill="url(#cResolved)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-6 flex flex-col" delay={0.2}>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-2">أسباب التذاكر الأكثر تكراراً</h3>
                <p className="text-xs text-slate-500 mb-4">أعلى الفئات تكراراً</p>
                <div className="flex-1 space-y-3">
                  {(reasons?.reasons || []).slice(0, 6).map((r: any, i: number) => (
                    <div key={i} className="flex items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-center mb-1">
                          <span className="text-sm font-bold text-slate-700 dark:text-slate-200 truncate">{r.category}</span>
                          <span className="text-xs font-bold text-slate-500 ms-2">{r.ticket_count}</span>
                        </div>
                        <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${r.percentage}%`, backgroundColor: pieColors[i % pieColors.length] }} />
                        </div>
                      </div>
                    </div>
                  ))}
                  {(!reasons?.reasons?.length) && <p className="text-sm text-slate-400 text-center py-4">لا توجد بيانات</p>}
                </div>
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-6 flex flex-col" delay={0.25}>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-2">التذاكر المتراكمة حسب العمر</h3>
                <div className="flex-1 w-full min-h-[220px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={backlog?.by_age || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis dataKey="age_bucket" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <Tooltip contentStyle={{ borderRadius: "12px", border: "none", fontFamily: "Tajawal" }} />
                      <Bar dataKey="ticket_count" name="عدد التذاكر" radius={[6, 6, 0, 0]}>
                        {(backlog?.by_age || []).map((_: any, i: number) => (
                          <Cell key={i} fill={["#10B981", "#F59E0B", "#E85C36", "#DC2626"][i] || "#94a3b8"} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="p-6 flex flex-col" delay={0.3}>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-2">توقع حجم التذاكر (الأسبوع القادم)</h3>
                <p className="text-xs text-slate-500 mb-3">بناءً على متوسط الـ 8 أسابيع الماضية</p>
                <div className="flex-1 w-full min-h-[200px]" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={forecast?.forecast || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.5} />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} tickFormatter={(v: string) => v?.slice(5)} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <Tooltip contentStyle={{ borderRadius: "12px", border: "none", fontFamily: "Tajawal" }} />
                      <Line type="monotone" dataKey="predicted" name="متوقع" stroke="#8B5CF6" strokeWidth={2.5} strokeDasharray="5 5" dot={{ fill: "#8B5CF6", r: 4 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>

            {comparison && (
              <Card className="p-6" delay={0.35}>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-4">مقارنة الفترات</h3>
                <p className="text-xs text-slate-500 mb-6">مقارنة الفترة الحالية بالفترة السابقة</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: "إجمالي التذاكر", p1: comparison.period1?.total, p2: comparison.period2?.total },
                    { label: "المحلولة", p1: comparison.period1?.resolved, p2: comparison.period2?.resolved },
                    { label: "متوسط وقت الحل", p1: comparison.period1?.avg_resolution_hours, p2: comparison.period2?.avg_resolution_hours, suffix: " س", invert: true },
                    { label: "امتثال SLA", p1: comparison.period1?.sla_compliance, p2: comparison.period2?.sla_compliance, suffix: "%" },
                  ].map((item, i) => {
                    const diff = item.p2 ? Math.round(((item.p1 - item.p2) / item.p2) * 100) : 0;
                    const isGood = item.invert ? diff <= 0 : diff >= 0;
                    return (
                      <div key={i} className="bg-slate-50 dark:bg-slate-700/30 rounded-xl p-4">
                        <p className="text-xs font-bold text-slate-500 mb-2">{item.label}</p>
                        <div className="flex items-end justify-between">
                          <span className="text-xl font-black text-slate-800 dark:text-white">{item.p1}{item.suffix || ""}</span>
                          {diff !== 0 && (
                            <span className={`text-xs font-bold flex items-center gap-0.5 ${isGood ? "text-emerald-600" : "text-red-600"}`}>
                              {isGood ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                              {Math.abs(diff)}%
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1">الفترة السابقة: {item.p2}{item.suffix || ""}</p>
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}
          </motion.div>
        )}

        {activeTab === "agents" && (
          <motion.div key="agents" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
            <div className="flex justify-end gap-2">
              <button onClick={() => handleExport("agents", "csv")} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-4 py-2 rounded-xl font-bold flex items-center gap-2 text-sm shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                <Download className="w-4 h-4" /> CSV
              </button>
              <button onClick={() => handleExport("agents", "xlsx")} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-4 py-2 rounded-xl font-bold flex items-center gap-2 text-sm shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                <FileText className="w-4 h-4" /> Excel
              </button>
            </div>
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-start min-w-[900px]">
                  <thead className="border-b border-slate-100 dark:border-slate-700 text-slate-400 text-[11px] font-bold uppercase bg-slate-50/50 dark:bg-slate-800/50">
                    <tr>
                      <th className="py-3.5 px-5 text-start">الموظف</th>
                      <th className="py-3.5 px-3 text-start">القسم</th>
                      <th className="py-3.5 px-3 text-center">إجمالي</th>
                      <th className="py-3.5 px-3 text-center">محلولة</th>
                      <th className="py-3.5 px-3 text-center">مفتوحة</th>
                      <th className="py-3.5 px-3 text-center">وقت الرد الأول</th>
                      <th className="py-3.5 px-3 text-center">وقت الحل</th>
                      <th className="py-3.5 px-3 text-center">SLA</th>
                      <th className="py-3.5 px-3 text-center">معدل الحل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                    {(agents?.agents || []).map((a: any, i: number) => {
                      const rate = a.total_tickets > 0 ? Math.round((a.resolved / a.total_tickets) * 100) : 0;
                      const slaRate = a.sla_total > 0 ? Math.round((a.sla_met / a.sla_total) * 100) : 100;
                      return (
                        <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors">
                          <td className="py-4 px-5">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                                {a.agent_name?.charAt(0)}
                              </div>
                              <span className="font-bold text-sm text-slate-800 dark:text-white">{a.agent_name}</span>
                            </div>
                          </td>
                          <td className="py-4 px-3 text-sm text-slate-500">{a.department || "—"}</td>
                          <td className="py-4 px-3 text-center text-sm font-bold text-slate-700 dark:text-slate-200">{a.total_tickets}</td>
                          <td className="py-4 px-3 text-center text-sm font-bold text-emerald-600">{a.resolved}</td>
                          <td className="py-4 px-3 text-center text-sm text-slate-500">{a.open_tickets}</td>
                          <td className="py-4 px-3 text-center text-sm font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                            {Number(a.avg_frt_minutes).toFixed(0)}د
                          </td>
                          <td className="py-4 px-3 text-center text-sm font-mono text-slate-600 dark:text-slate-300" dir="ltr">
                            {Number(a.avg_resolution_hours).toFixed(1)}س
                          </td>
                          <td className="py-4 px-3 text-center">
                            <span className={`text-xs font-bold px-2 py-1 rounded-md ${slaRate >= 80 ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" : slaRate >= 50 ? "text-amber-600 bg-amber-50 dark:bg-amber-500/10" : "text-red-600 bg-red-50 dark:bg-red-500/10"}`}>
                              {slaRate}%
                            </span>
                          </td>
                          <td className="py-4 px-3">
                            <div className="flex items-center gap-2 justify-center">
                              <div className="w-20 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                                <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${rate}%` }} />
                              </div>
                              <span className="text-xs font-bold text-slate-500 w-8">{rate}%</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {!agents?.agents?.length && (
                      <tr><td colSpan={9} className="py-12 text-center text-slate-400 text-sm">لا توجد بيانات</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Card>
          </motion.div>
        )}

        {activeTab === "departments" && (
          <motion.div key="departments" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
            <div className="flex justify-end gap-2">
              <button onClick={() => handleExport("departments", "csv")} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 text-xs shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button onClick={() => handleExport("departments", "xlsx")} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 text-xs shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                <FileText className="w-3.5 h-3.5" /> Excel
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {(depts?.departments || []).map((d: any, i: number) => {
                const rate = d.total_tickets > 0 ? Math.round((d.resolved / d.total_tickets) * 100) : 0;
                const slaRate = d.sla_total > 0 ? Math.round((d.sla_met / d.sla_total) * 100) : 100;
                return (
                  <Card key={i} className="p-5 relative overflow-hidden" delay={i * 0.05}>
                    <div className="absolute top-0 start-0 end-0 h-1" style={{ backgroundColor: d.color || "#94a3b8" }} />
                    <h3 className="text-base font-bold text-slate-800 dark:text-white mb-4">{d.department_name}</h3>
                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-slate-500">إجمالي التذاكر</span>
                        <span className="text-sm font-bold text-slate-800 dark:text-white">{d.total_tickets}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-slate-500">المحلولة</span>
                        <span className="text-sm font-bold text-emerald-600">{d.resolved}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-slate-500">المفتوحة</span>
                        <span className="text-sm font-bold text-amber-600">{d.open_tickets}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-slate-500">متوسط وقت الحل</span>
                        <span className="text-sm font-bold text-slate-600 dark:text-slate-300" dir="ltr">{Number(d.avg_resolution_hours).toFixed(1)} ساعة</span>
                      </div>
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                        <div className="flex justify-between items-center mb-1.5">
                          <span className="text-xs text-slate-500">معدل الحل</span>
                          <span className="text-xs font-bold text-slate-600">{rate}%</span>
                        </div>
                        <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all" style={{ width: `${rate}%`, backgroundColor: d.color || "#E85C36" }} />
                        </div>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-slate-500">امتثال SLA</span>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${slaRate >= 80 ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10" : "text-red-600 bg-red-50 dark:bg-red-500/10"}`}>
                          {slaRate}%
                        </span>
                      </div>
                    </div>
                  </Card>
                );
              })}
              {!depts?.departments?.length && (
                <div className="col-span-full text-center py-12 text-slate-400">لا توجد بيانات</div>
              )}
            </div>

            {(depts?.departments || []).length > 0 && (
              <Card className="p-6" delay={0.2}>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-4">مقارنة الأقسام</h3>
                <div className="w-full min-h-[300px]" dir="ltr">
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={depts?.departments || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" strokeOpacity={0.5} />
                      <XAxis dataKey="department_name" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <Tooltip contentStyle={{ borderRadius: "12px", border: "none", fontFamily: "Tajawal" }} />
                      <Bar dataKey="total_tickets" name="إجمالي" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="resolved" name="محلولة" fill="#10B981" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="open_tickets" name="مفتوحة" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}
          </motion.div>
        )}

        {activeTab === "sla" && (
          <motion.div key="sla" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-6">
            {(userRole === "admin" || userRole === "supervisor") && (
              <div className="flex justify-end gap-2">
                <button onClick={() => handleExport("sla", "csv")} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 text-xs shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
                <button onClick={() => handleExport("sla", "xlsx")} className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 text-xs shadow-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-all">
                  <FileText className="w-3.5 h-3.5" /> Excel
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="p-6" delay={0.05}>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-6">امتثال SLA حسب القسم</h3>
                {(sla?.by_department || []).length > 0 ? (
                  <div className="space-y-4">
                    {(sla?.by_department || []).map((d: any, i: number) => {
                      const rate = d.total > 0 ? Math.round((d.met / d.total) * 100) : 100;
                      return (
                        <div key={i}>
                          <div className="flex justify-between items-center mb-1.5">
                            <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{d.name}</span>
                            <div className="flex items-center gap-3 text-xs">
                              <span className="text-emerald-600 font-bold">ملتزم: {d.met}</span>
                              <span className="text-red-600 font-bold">متجاوز: {d.breached}</span>
                              <span className={`font-bold px-2 py-0.5 rounded-md ${rate >= 80 ? "text-emerald-600 bg-emerald-50" : "text-red-600 bg-red-50"}`}>{rate}%</span>
                            </div>
                          </div>
                          <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden flex">
                            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${rate}%` }} />
                            <div className="h-full bg-red-500 transition-all" style={{ width: `${100 - rate}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : <p className="text-sm text-slate-400 text-center py-8">لا توجد بيانات SLA</p>}
              </Card>

              <Card className="p-6" delay={0.1}>
                <h3 className="text-base font-bold text-slate-800 dark:text-white mb-6">امتثال SLA حسب الوكيل</h3>
                {(sla?.by_agent || []).length > 0 ? (
                  <div className="space-y-4">
                    {(sla?.by_agent || []).map((a: any, i: number) => {
                      const rate = a.total > 0 ? Math.round((a.met / a.total) * 100) : 100;
                      return (
                        <div key={i}>
                          <div className="flex justify-between items-center mb-1.5">
                            <div className="flex items-center gap-2">
                              <div className="w-6 h-6 rounded-full bg-primary/10 text-primary flex items-center justify-center text-[10px] font-bold">
                                {a.name?.charAt(0)}
                              </div>
                              <span className="text-sm font-bold text-slate-700 dark:text-slate-200">{a.name}</span>
                            </div>
                            <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${rate >= 80 ? "text-emerald-600 bg-emerald-50" : "text-red-600 bg-red-50"}`}>{rate}%</span>
                          </div>
                          <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden flex">
                            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${rate}%` }} />
                            <div className="h-full bg-red-500 transition-all" style={{ width: `${100 - rate}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : <p className="text-sm text-slate-400 text-center py-8">لا توجد بيانات SLA</p>}
              </Card>
            </div>
          </motion.div>
        )}

        {activeTab === "heatmap" && (
          <motion.div key="heatmap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Card className="p-6">
              <h3 className="text-base font-bold text-slate-800 dark:text-white mb-2">خريطة حرارية لضغط التذاكر</h3>
              <p className="text-xs text-slate-500 mb-6">توزيع التذاكر حسب اليوم والساعة</p>
              {heatmapGrid && (heatmapGrid as any).grid ? (
                <div className="overflow-x-auto">
                  <div className="min-w-[700px]">
                    <div className="flex items-center mb-2">
                      <div className="w-24" />
                      {HOURS.map(h => (
                        <div key={h} className="flex-1 text-center text-[10px] text-slate-400 font-bold">{h}</div>
                      ))}
                    </div>
                    {(heatmapGrid as any).grid.map((row: number[], dayIdx: number) => (
                      <div key={dayIdx} className="flex items-center mb-1">
                        <div className="w-24 text-xs font-bold text-slate-600 dark:text-slate-300 pe-2 text-end">{DAY_NAMES[dayIdx]}</div>
                        {row.map((val: number, hr: number) => {
                          const maxVal = (heatmapGrid as any).maxVal || 1;
                          const intensity = maxVal > 0 ? val / maxVal : 0;
                          return (
                            <div key={hr} className="flex-1 px-[1px]">
                              <div
                                className="h-7 rounded-sm transition-colors cursor-default"
                                style={{
                                  backgroundColor: val === 0
                                    ? "var(--color-muted, #f1f5f9)"
                                    : `rgba(232, 92, 54, ${0.15 + intensity * 0.85})`,
                                }}
                                title={`${DAY_NAMES[dayIdx]} ${hr}:00 — ${val} تذكرة`}
                              />
                            </div>
                          );
                        })}
                      </div>
                    ))}
                    <div className="flex items-center justify-end gap-2 mt-4">
                      <span className="text-[10px] text-slate-400">أقل</span>
                      {[0.1, 0.3, 0.5, 0.7, 1].map((o, i) => (
                        <div key={i} className="w-5 h-4 rounded-sm" style={{ backgroundColor: `rgba(232, 92, 54, ${o})` }} />
                      ))}
                      <span className="text-[10px] text-slate-400">أكثر</span>
                    </div>
                  </div>
                </div>
              ) : <p className="text-sm text-slate-400 text-center py-8">لا توجد بيانات كافية</p>}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
