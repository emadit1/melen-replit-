import React from "react";
import { useGetDashboardStats } from "@workspace/api-client-react";
import { motion } from "framer-motion";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, CartesianGrid, PieChart, Pie, Cell } from "recharts";
import { Download, Calendar, TrendingUp, Clock, Users, Target, Activity } from "lucide-react";

export default function Reports() {
  const { data: stats, isLoading } = useGetDashboardStats();

  const mockTrendData = [
    { name: 'السبت', tickets: 40, resolved: 35 },
    { name: 'الأحد', tickets: 30, resolved: 28 },
    { name: 'الإثنين', tickets: 55, resolved: 45 },
    { name: 'الثلاثاء', tickets: 45, resolved: 42 },
    { name: 'الأربعاء', tickets: 60, resolved: 50 },
    { name: 'الخميس', tickets: 80, resolved: 70 },
    { name: 'الجمعة', tickets: 65, resolved: 60 },
  ];

  const kpis = [
    { label: "متوسط وقت الرد", value: "1.5 ساعة", trend: "-12%", isGood: true, icon: Clock, color: "text-blue-500", bg: "bg-blue-500/10" },
    { label: "نسبة تحقيق SLA", value: "94%", trend: "+2.5%", isGood: true, icon: Target, color: "text-emerald-500", bg: "bg-emerald-500/10" },
    { label: "رضا العملاء (CSAT)", value: "4.8/5", trend: "+0.2", isGood: true, icon: Activity, color: "text-amber-500", bg: "bg-amber-500/10" },
    { label: "إنتاجية الموظفين", value: "12 ت/يوم", trend: "-5%", isGood: false, icon: Users, color: "text-purple-500", bg: "bg-purple-500/10" },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">التقارير المتقدمة</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">تحليلات الأداء ومقاييس الجودة مفصلة</p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <button className="flex-1 sm:flex-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 px-4 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all text-sm shadow-sm">
            <Calendar className="w-4 h-4" />
            آخر 7 أيام
          </button>
          <button className="flex-1 sm:flex-none bg-gradient-to-r from-primary to-[#FF7A52] text-white px-4 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/20 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all text-sm">
            <Download className="w-4 h-4" />
            تصدير
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="bg-white dark:bg-slate-800 p-5 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm"
          >
            <div className="flex justify-between items-start mb-4">
              <div className={`p-3 rounded-xl ${kpi.bg}`}>
                <kpi.icon className={`w-5 h-5 ${kpi.color}`} />
              </div>
              <span className={`text-xs font-bold px-2 py-1 rounded-md flex items-center gap-1 ${kpi.isGood ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10' : 'text-red-600 bg-red-50 dark:bg-red-500/10'}`}>
                {kpi.trend}
                <TrendingUp className={`w-3 h-3 ${kpi.isGood ? '' : 'rotate-180'}`} />
              </span>
            </div>
            <h3 className="text-2xl font-black text-slate-800 dark:text-white mb-1" dir="ltr">{kpi.value}</h3>
            <p className="text-sm font-bold text-slate-500">{kpi.label}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend Chart */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm lg:col-span-2 flex flex-col"
        >
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-base font-bold text-slate-800 dark:text-white">حجم التذاكر والإنجاز (معدل يومي)</h3>
            <div className="flex items-center gap-4 text-xs font-bold">
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-[#E85C36]"></span> واردة</div>
              <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm bg-emerald-500"></span> محلولة</div>
            </div>
          </div>
          <div className="flex-1 w-full min-h-[300px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mockTrendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorTickets" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E85C36" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#E85C36" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorResolved" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" strokeOpacity={0.5} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#94a3b8' }} dx={-10} />
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: 'var(--color-card)', color: 'var(--color-foreground)' }} />
                <Area type="monotone" dataKey="tickets" name="واردة" stroke="#E85C36" strokeWidth={3} fillOpacity={1} fill="url(#colorTickets)" />
                <Area type="monotone" dataKey="resolved" name="محلولة" stroke="#10B981" strokeWidth={3} fillOpacity={1} fill="url(#colorResolved)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* SLA Pie Chart */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col"
        >
          <h3 className="text-base font-bold text-slate-800 dark:text-white mb-2">امتثال SLA</h3>
          <p className="text-xs text-slate-500 mb-6">نسبة التذاكر المحلولة ضمن الوقت المحدد</p>
          <div className="flex-1 relative flex items-center justify-center min-h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={[{ name: 'ضمن SLA', value: 85 }, { name: 'تجاوز SLA', value: 15 }]}
                  cx="50%" cy="50%"
                  innerRadius={70}
                  outerRadius={90}
                  paddingAngle={5}
                  dataKey="value"
                  stroke="none"
                >
                  <Cell fill="#10B981" />
                  <Cell fill="#EF4444" />
                </Pie>
                <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: 'var(--color-card)' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-3xl font-black text-slate-800 dark:text-white">85%</span>
              <span className="text-xs font-bold text-slate-500">امتثال</span>
            </div>
          </div>
          <div className="flex justify-center gap-4 mt-4 text-sm font-bold">
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400"><span className="w-3 h-3 rounded-full bg-emerald-500"></span> ضمن SLA</div>
            <div className="flex items-center gap-2 text-red-600 dark:text-red-400"><span className="w-3 h-3 rounded-full bg-red-500"></span> تجاوز SLA</div>
          </div>
        </motion.div>

        {/* Agent Performance Table */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col lg:col-span-3 overflow-hidden"
        >
          <h3 className="text-base font-bold text-slate-800 dark:text-white mb-6">أداء فريق الدعم بالتفصيل</h3>
          <div className="flex-1 overflow-x-auto -mx-6 px-6">
            <table className="w-full text-start min-w-[800px]">
              <thead className="border-b border-slate-100 dark:border-slate-700 text-slate-400 text-xs font-bold uppercase">
                <tr>
                  <th className="py-3 text-start">الموظف</th>
                  <th className="py-3 text-start">التذاكر المعينة</th>
                  <th className="py-3 text-start">المغلقة</th>
                  <th className="py-3 text-start">متوسط وقت الرد</th>
                  <th className="py-3 text-start">رضا العملاء</th>
                  <th className="py-3 text-start">الأداء العام</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                {isLoading ? (
                   <tr><td colSpan={6} className="py-8 text-center text-slate-400 text-sm">جاري التحميل...</td></tr>
                ) : stats?.agent_performance?.map((agent, i) => (
                  <tr key={i} className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors">
                    <td className="py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                          {agent.agent_name?.charAt(0) || 'U'}
                        </div>
                        <span className="font-bold text-sm text-slate-800 dark:text-white">{agent.agent_name}</span>
                      </div>
                    </td>
                    <td className="py-4 text-sm font-medium text-slate-600 dark:text-slate-300">{(agent.assigned ?? 0) + (agent.closed ?? 0)}</td>
                    <td className="py-4 text-sm font-bold text-emerald-600 dark:text-emerald-400">{agent.closed ?? 0}</td>
                    <td className="py-4 text-sm text-slate-500 font-mono" dir="ltr">1.2h</td>
                    <td className="py-4">
                      <div className="flex items-center gap-1 text-amber-500 text-sm font-bold">
                        <span>4.8</span>
                        <span>★</span>
                      </div>
                    </td>
                    <td className="py-4 w-48">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${Math.min(100, ((agent.closed ?? 0) / ((agent.assigned ?? 0) + (agent.closed ?? 0) || 1)) * 100)}%` }}></div>
                        </div>
                        <span className="text-xs font-bold text-slate-500 w-8">{Math.round(((agent.closed ?? 0) / ((agent.assigned ?? 0) + (agent.closed ?? 0) || 1)) * 100)}%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {!stats?.agent_performance?.length && !isLoading && (
                  <tr><td colSpan={6} className="py-12 text-center text-slate-400 text-sm">لا توجد بيانات كافية للفترة المحددة</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
