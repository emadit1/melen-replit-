import React, { useState } from "react";
import { useListTickets, useUpdateTicketStatus } from "@workspace/api-client-react";
import { useMutation } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Filter, MoreHorizontal, Plus, X, MessageSquare, Clock, Send, Ticket as TicketIcon, Sparkles, Brain, MessageSquarePlus, FileText, Smile, Frown, Meh, Copy, Check } from "lucide-react";
import { formatRelativeTime, getStatusColor, getStatusLabel, getPriorityLabel, cn, getPriorityColor } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

export default function Tickets() {
  const [activeTab, setActiveTab] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [showSanad, setShowSanad] = useState(false);
  const [sentimentData, setSentimentData] = useState<any>(null);
  const [suggestedReply, setSuggestedReply] = useState<any>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const sentimentMutation = useMutation({
    mutationFn: (data: { text: string; ticket_id: number }) => apiFetch("/ai/sentiment", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (data) => setSentimentData(data),
  });

  const suggestReplyMutation = useMutation({
    mutationFn: (data: { ticket_id: number }) => apiFetch("/ai/suggest-reply", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (data) => setSuggestedReply(data),
  });

  const summarizeMutation = useMutation({
    mutationFn: (data: { ticket_id: number }) => apiFetch("/ai/summarize", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (data) => setSummary(data.summary),
  });

  const { data, isLoading, refetch } = useListTickets({ 
    status: activeTab || undefined,
    search: search || undefined
  });

  const updateStatusMutation = useUpdateTicketStatus();

  const selectedTicket = data?.tickets?.find(t => t.id === selectedTicketId);

  const tabs = [
    { id: "", label: "الكل" },
    { id: "open", label: "مفتوحة" },
    { id: "progress", label: "قيد المعالجة" },
    { id: "waiting", label: "بانتظار العميل" },
    { id: "closed", label: "مغلقة" },
  ];

  const handleStatusChange = async (status: string) => {
    if (!selectedTicketId) return;
    await updateStatusMutation.mutateAsync({
      id: selectedTicketId,
      data: { status: status as any }
    });
    refetch();
  };

  return (
    <div className="h-full flex flex-col relative -mx-4 md:-mx-6 lg:-mx-8 -my-4 md:-my-6 lg:-my-8">
      {/* Header & Actions */}
      <div className="px-4 md:px-6 lg:px-8 pt-4 md:pt-6 lg:pt-8 shrink-0 bg-background">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white">التذاكر</h2>
            <p className="text-slate-500 text-sm mt-1 font-medium">إدارة ومتابعة طلبات العملاء</p>
          </div>
          <button className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/25 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all">
            <Plus className="w-5 h-5" />
            تذكرة جديدة
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-2 border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col lg:flex-row items-center justify-between gap-4 mb-6">
          <div className="flex overflow-x-auto hide-scrollbar w-full lg:w-auto p-1 gap-1">
            {tabs.map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2 text-sm font-bold rounded-xl whitespace-nowrap transition-all ${
                  activeTab === tab.id 
                    ? "bg-primary/10 text-primary" 
                    : "text-slate-500 hover:bg-slate-50 dark:hover:bg-slate-700/50"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 w-full lg:w-auto pe-2">
            <div className="relative w-full lg:w-64">
              <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
              <input 
                type="text" 
                placeholder="بحث برقم التذكرة أو العميل..." 
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 ps-9 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              />
            </div>
            <button className="p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors">
              <Filter className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex overflow-hidden px-4 md:px-6 lg:px-8 pb-4 md:pb-6 lg:pb-8">
        
        {/* Table */}
        <div className={cn("flex-1 bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col min-h-0 transition-all", selectedTicketId && "hidden xl:flex xl:w-2/3 xl:flex-none")}>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-start">
              <thead className="bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-700 text-slate-500 text-xs font-bold uppercase sticky top-0 z-10 backdrop-blur-md">
                <tr>
                  <th className="px-6 py-4 text-start font-bold">الرقم</th>
                  <th className="px-6 py-4 text-start font-bold">العميل</th>
                  <th className="px-6 py-4 text-start font-bold">القسم / الموظف</th>
                  <th className="px-6 py-4 text-start font-bold">الحالة</th>
                  <th className="px-6 py-4 text-start font-bold">تحديث</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="text-center py-12">
                      <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin mx-auto"></div>
                    </td>
                  </tr>
                ) : data?.tickets?.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-slate-500 font-medium">لا توجد تذاكر متطابقة</td>
                  </tr>
                ) : data?.tickets?.map((ticket, i) => (
                  <motion.tr 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    key={ticket.id} 
                    onClick={() => setSelectedTicketId(ticket.id)}
                    className={cn(
                      "hover:bg-slate-50/50 dark:hover:bg-slate-700/20 cursor-pointer transition-colors group",
                      selectedTicketId === ticket.id && "bg-primary/5 dark:bg-primary/10"
                    )}
                  >
                    <td className="px-6 py-4">
                      <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">#{ticket.ticket_number || ticket.id}</span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-bold text-sm text-slate-800 dark:text-white mb-0.5 group-hover:text-primary transition-colors">{ticket.subject}</div>
                      <div className="text-xs text-slate-500 font-medium flex gap-2">
                        <span>{ticket.customer_name}</span>
                        <span>•</span>
                        <span className={cn("px-1.5 py-0.5 rounded text-[10px]", getPriorityColor(ticket.priority))}>{getPriorityLabel(ticket.priority)}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-slate-800 dark:text-white font-medium">{ticket.department_name || '—'}</div>
                      <div className="text-xs text-slate-500">{ticket.assigned_to_name || 'غير معين'}</div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-md border ${getStatusColor(ticket.status)}`}>
                        {getStatusLabel(ticket.status)}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="text-sm text-slate-600 dark:text-slate-300">{formatRelativeTime(ticket.updated_at || ticket.created_at)}</div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ticket Panel Overlay / Side Panel */}
        <AnimatePresence>
          {selectedTicket && (
            <>
              {/* Mobile Backdrop */}
              <motion.div 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 xl:hidden"
                onClick={() => setSelectedTicketId(null)}
              />
              
              <motion.div
                initial={{ x: "-100%", opacity: 0.5 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: "-100%", opacity: 0.5 }}
                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                className="fixed xl:static inset-y-0 start-0 w-full md:w-[400px] lg:w-[500px] xl:w-1/3 bg-white dark:bg-slate-900 shadow-2xl xl:shadow-sm z-50 flex flex-col border-e xl:border-s xl:border-e-0 border-slate-200 dark:border-slate-800 xl:ms-6 xl:rounded-2xl"
              >
                <div className="p-4 md:p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50 shrink-0 xl:rounded-t-2xl">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                      <TicketIcon className="w-5 h-5 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-black text-lg text-slate-900 dark:text-white truncate">تفاصيل التذكرة</h3>
                      <p className="text-xs font-mono text-slate-500 truncate">#{selectedTicket.ticket_number || selectedTicket.id}</p>
                    </div>
                  </div>
                  <button onClick={() => setSelectedTicketId(null)} className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 transition-colors shrink-0">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                
                <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6 md:space-y-8">
                  <div className="space-y-4">
                    <div className="flex justify-between items-start">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">معلومات العميل</h4>
                      <select 
                        value={selectedTicket.status}
                        onChange={(e) => handleStatusChange(e.target.value)}
                        disabled={updateStatusMutation.isPending}
                        className={cn("text-xs font-bold px-2 py-1 rounded-md border outline-none appearance-none cursor-pointer", getStatusColor(selectedTicket.status))}
                      >
                        <option value="open">مفتوحة</option>
                        <option value="progress">قيد المعالجة</option>
                        <option value="waiting">بانتظار العميل</option>
                        <option value="closed">مغلقة</option>
                        <option value="resolved">محلولة</option>
                      </select>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700">
                      <div className="font-bold text-slate-900 dark:text-white text-lg mb-1">{selectedTicket.customer_name}</div>
                      <div className="text-sm text-slate-500 mb-3">{selectedTicket.customer_email || 'لا يوجد بريد'}</div>
                      <div className="flex gap-2">
                        <span className="text-xs bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-1 rounded-lg font-medium shadow-sm">قناة: {selectedTicket.channel}</span>
                        <span className="text-xs bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-1 rounded-lg font-medium shadow-sm">قسم: {selectedTicket.department_name || '-'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">المشكلة ({selectedTicket.subject})</h4>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 whitespace-pre-wrap">
                      {selectedTicket.description || 'لا يوجد تفاصيل.'}
                    </p>
                  </div>

                  <div className="space-y-4">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest">الملاحظات والردود</h4>
                    <div className="text-center py-8 text-sm text-slate-500 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                      لا توجد ردود بعد
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-primary" />
                        المساعد سند
                      </h4>
                      <button
                        onClick={() => setShowSanad(!showSanad)}
                        className="text-xs font-bold text-primary hover:text-primary/80 transition-colors"
                      >
                        {showSanad ? "إخفاء" : "إظهار"}
                      </button>
                    </div>

                    <AnimatePresence>
                      {showSanad && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="overflow-hidden space-y-3"
                        >
                          <div className="flex gap-2 flex-wrap">
                            <button
                              onClick={() => sentimentMutation.mutate({ text: selectedTicket.description || selectedTicket.subject, ticket_id: selectedTicket.id })}
                              disabled={sentimentMutation.isPending}
                              className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl bg-violet-50 dark:bg-violet-500/10 text-violet-700 dark:text-violet-400 hover:bg-violet-100 dark:hover:bg-violet-500/20 transition-colors disabled:opacity-50"
                            >
                              <Brain className="w-3.5 h-3.5" />
                              {sentimentMutation.isPending ? "جاري..." : "تحليل المشاعر"}
                            </button>
                            <button
                              onClick={() => suggestReplyMutation.mutate({ ticket_id: selectedTicket.id })}
                              disabled={suggestReplyMutation.isPending}
                              className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
                            >
                              <MessageSquarePlus className="w-3.5 h-3.5" />
                              {suggestReplyMutation.isPending ? "جاري..." : "اقتراح رد"}
                            </button>
                            <button
                              onClick={() => summarizeMutation.mutate({ ticket_id: selectedTicket.id })}
                              disabled={summarizeMutation.isPending}
                              className="flex items-center gap-1.5 text-xs font-bold px-3 py-2 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/20 transition-colors disabled:opacity-50"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              {summarizeMutation.isPending ? "جاري..." : "تلخيص"}
                            </button>
                          </div>

                          {sentimentData && (
                            <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 border border-slate-100 dark:border-slate-700">
                              <div className="flex items-center gap-2 mb-1">
                                {sentimentData.sentiment === "angry" ? <Frown className="w-4 h-4 text-red-500" /> : sentimentData.sentiment === "satisfied" ? <Smile className="w-4 h-4 text-emerald-500" /> : <Meh className="w-4 h-4 text-amber-500" />}
                                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${sentimentData.sentiment === "angry" ? "bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400" : sentimentData.sentiment === "satisfied" ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400"}`}>
                                  {sentimentData.label_ar} ({sentimentData.score}%)
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-1">{sentimentData.reason}</p>
                            </div>
                          )}

                          {suggestedReply && (
                            <div className="bg-emerald-50/50 dark:bg-emerald-500/5 rounded-xl p-3 border border-emerald-100 dark:border-emerald-500/20">
                              <div className="flex items-center justify-between mb-2">
                                <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">الرد المقترح</span>
                                <button
                                  onClick={() => { navigator.clipboard.writeText(suggestedReply.suggested_reply); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
                                  className="text-xs text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 transition-colors"
                                >
                                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                              </div>
                              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{suggestedReply.suggested_reply}</p>
                              {suggestedReply.notes && <p className="text-xs text-slate-400 mt-2 border-t border-emerald-100 dark:border-emerald-500/20 pt-2">{suggestedReply.notes}</p>}
                            </div>
                          )}

                          {summary && (
                            <div className="bg-blue-50/50 dark:bg-blue-500/5 rounded-xl p-3 border border-blue-100 dark:border-blue-500/20">
                              <span className="text-xs font-bold text-blue-700 dark:text-blue-400 block mb-1">ملخص التذكرة</span>
                              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{summary}</p>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className="p-4 md:p-6 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 xl:rounded-b-2xl">
                  <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 transition-all">
                    <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-100 dark:border-slate-700/50 bg-slate-100/50 dark:bg-slate-900/50">
                      <button className="text-xs font-bold px-2 py-1 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400">رد للعميل</button>
                      <button className="text-xs font-bold px-2 py-1 rounded hover:bg-slate-200 text-slate-600 dark:hover:bg-slate-700 dark:text-slate-300 transition-colors">ملاحظة داخلية</button>
                    </div>
                    <textarea 
                      rows={3}
                      placeholder="اكتب ردك هنا..."
                      className="w-full bg-transparent border-none p-3 text-sm focus:outline-none resize-none outline-none dark:text-white"
                    ></textarea>
                    <div className="flex justify-between items-center px-3 py-2 bg-slate-100/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700/50">
                      <div className="flex gap-1">
                         <button className="p-1.5 text-slate-400 hover:text-primary transition-colors rounded"><Clock className="w-4 h-4" /></button>
                      </div>
                      <button className="bg-primary hover:bg-primary/90 text-white rounded-lg px-4 py-1.5 text-sm font-bold flex items-center gap-2 transition-colors">
                        <span>إرسال</span>
                        <Send className="w-3.5 h-3.5 rtl:-scale-x-100" />
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
