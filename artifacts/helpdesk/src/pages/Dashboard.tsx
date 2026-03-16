import React from "react";
import { useGetDashboardStats, useListTickets } from "@workspace/api-client-react";
import { motion } from "framer-motion";
import { Ticket, Clock, CheckCircle2, AlertCircle, RefreshCw } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, Tooltip as RechartsTooltip, ResponsiveContainer, Cell, PieChart, Pie } from "recharts";
import { formatRelativeTime, getStatusColor, getStatusLabel } from "@/lib/utils";
import { Link } from "wouter";

export default function Dashboard() {
  const { data: stats, isLoading, refetch } = useGetDashboardStats();
  const { data: ticketsData } = useListTickets({ limit: 5 });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  const kpis = [
    { label: "المفتوحة", value: stats?.open_tickets || 0, icon: AlertCircle, color: "bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400" },
    { label: "قيد المعالجة", value: stats?.in_progress_tickets || 0, icon: Clock, color: "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" },
    { label: "المغلقة", value: stats?.closed_tickets || 0, icon: CheckCircle2, color: "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" },
    { label: "المتأخرة", value: stats?.overdue_tickets || 0, icon: AlertCircle, color: "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400" },
  ];

  const pieColors = ['#E85C36', '#2563EB', '#10B981', '#F59E0B', '#8B5CF6'];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-2">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">نظرة عامة</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">متابعة أداء الدعم الفني بشكل حي</p>
        </div>
        <button onClick={() => refetch()} className="p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm hover:shadow-md hover:border-primary/30 transition-all text-slate-600 dark:text-slate-300">
          <RefreshCw className="w-5 h-5" />
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, i) => (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            key={i} 
            className="bg-white dark:bg-slate-800 rounded-2xl p-5 border border-slate-100 dark:border-slate-700 shadow-sm relative overflow-hidden group hover:border-primary/30 transition-colors"
          >
            <div className="absolute -start-6 -top-6 w-24 h-24 bg-gradient-to-br from-slate-50 to-transparent dark:from-slate-700/50 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"></div>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart */}
        <motion.div 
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
                <RechartsTooltip cursor={{ fill: 'transparent' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: 'var(--color-card)', color: 'var(--color-foreground)' }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {stats?.tickets_by_department?.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#E85C36' : '#2563EB'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Tickets By Status */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.4 }}
          className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col"
        >
          <h3 className="text-base font-bold text-slate-800 dark:text-white mb-2">حالة التذاكر</h3>
          <div className="flex-1 flex flex-col min-h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stats?.tickets_by_status || []}
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="count"
                  nameKey="status"
                  stroke="none"
                >
                  {stats?.tickets_by_status?.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={pieColors[index % pieColors.length]} />
                  ))}
                </Pie>
                <RechartsTooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', backgroundColor: 'var(--color-card)' }} />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex flex-wrap justify-center gap-3 mt-4">
              {stats?.tickets_by_status?.map((entry, index) => (
                <div key={entry.status} className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: pieColors[index % pieColors.length] }}></span>
                  {getStatusLabel(entry.status)}
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        {/* Recent Tickets */}
        <motion.div 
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
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">لا توجد تذاكر حديثة</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
