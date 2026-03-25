import React, { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useGetDashboardStats } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import { Bot, Send, Plus, MessageCircle, Trash2, Sparkles, Pin, PinOff, AlertTriangle, Ticket, Clock, TrendingUp, Menu, X, Loader2 } from "lucide-react";
import { apiFetch, apiStream } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface Conversation {
  id: number;
  title: string;
  is_pinned?: boolean;
  created_at: string;
  updated_at: string;
}

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  created_at: string;
}

export default function Copilot() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [activeConvId, setActiveConvId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);

  const { data: stats } = useGetDashboardStats();

  const { data: conversations = [] } = useQuery<Conversation[]>({
    queryKey: ["copilot-conversations"],
    queryFn: () => apiFetch("/copilot/conversations"),
  });

  const { data: messages = [], refetch: refetchMessages } = useQuery<Message[]>({
    queryKey: ["copilot-messages", activeConvId],
    queryFn: () => activeConvId ? apiFetch(`/copilot/conversations/${activeConvId}/messages`) : Promise.resolve([]),
    enabled: !!activeConvId,
  });

  const createConversation = useMutation({
    mutationFn: () => apiFetch("/copilot/conversations", { method: "POST" }),
    onSuccess: (data: Conversation) => {
      queryClient.invalidateQueries({ queryKey: ["copilot-conversations"] });
      setActiveConvId(data.id);
    },
  });

  const deleteConversation = useMutation({
    mutationFn: (id: number) => apiFetch(`/copilot/conversations/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copilot-conversations"] });
      if (activeConvId === deleteConfirmId) {
        setActiveConvId(null);
      }
      setDeleteConfirmId(null);
    },
  });

  const togglePin = useMutation({
    mutationFn: (id: number) => apiFetch(`/copilot/conversations/${id}/pin`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["copilot-conversations"] });
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamText]);

  const handleSend = async () => {
    if (!input.trim() || streaming) return;

    let convId = activeConvId;
    if (!convId) {
      const conv = await createConversation.mutateAsync();
      convId = conv.id;
    }

    const userMessage = input.trim();
    setInput("");
    setStreaming(true);
    setStreamText("");

    queryClient.setQueryData<Message[]>(["copilot-messages", convId], (old = []) => [
      ...old,
      { id: Date.now(), role: "user", content: userMessage, created_at: new Date().toISOString() },
    ]);

    try {
      await apiStream(
        `/copilot/conversations/${convId}/messages`,
        { content: userMessage },
        (chunk) => setStreamText((prev) => prev + chunk),
        () => {
          setStreaming(false);
          setStreamText("");
          refetchMessages();
          queryClient.invalidateQueries({ queryKey: ["copilot-conversations"] });
        },
      );
    } catch (e) {
      setStreaming(false);
      setStreamText("");
      const errMsg = e instanceof Error ? e.message : "خطأ غير معروف";
      queryClient.setQueryData<Message[]>(["copilot-messages", convId], (old = []) => [
        ...old,
        { id: Date.now() + 1, role: "assistant", content: `عذراً، حدث خطأ: ${errMsg}`, created_at: new Date().toISOString() },
      ]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const dynamicSuggestions = (() => {
    if (!stats) return [
      "كم عدد التذاكر المفتوحة اليوم؟",
      "اقترح رداً على عميل غاضب",
      "ما هي أكثر المشاكل تكراراً؟",
      "ساعدني في صياغة رد احترافي",
    ];

    const suggestions: { icon: React.ElementType; text: string; color: string }[] = [];
    const todayCount = stats.tickets_today ?? 0;
    const overdueCount = stats.overdue_tickets ?? 0;
    const avgHours = stats.avg_resolution_hours ?? 0;

    if (todayCount > 0) {
      suggestions.push({ icon: Ticket, text: `وصلتنا ${todayCount} تذكرة اليوم - ما الأولوية؟`, color: "text-blue-500" });
    }
    if (overdueCount > 0) {
      suggestions.push({ icon: AlertTriangle, text: `${overdueCount} تذاكر متأخرة عن SLA - ساعدني بالتعامل`, color: "text-red-500" });
    }
    if (avgHours > 0) {
      suggestions.push({ icon: TrendingUp, text: `متوسط وقت الحل ${avgHours.toFixed(1)} ساعة - كيف نحسّنه؟`, color: "text-emerald-500" });
    }
    suggestions.push({ icon: Clock, text: "ساعدني في صياغة رد احترافي لعميل", color: "text-primary" });

    return suggestions;
  })();

  return (
    <div className="h-full flex flex-col relative -mx-4 md:-mx-6 lg:-mx-8 -my-4 md:-my-6 lg:-my-8">
      <div className="flex flex-1 overflow-hidden">
        {showMobileSidebar && (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 md:hidden" onClick={() => setShowMobileSidebar(false)} />
        )}
        <aside className={`${showMobileSidebar ? "fixed inset-y-0 end-0 z-50 w-72 shadow-2xl" : "hidden"} md:static md:flex w-72 flex-col bg-white dark:bg-slate-800 border-e border-slate-200 dark:border-slate-700 shrink-0`}>
          <div className="p-4 border-b border-slate-100 dark:border-slate-700 flex items-center gap-2">
            <button
              onClick={() => { createConversation.mutate(); setShowMobileSidebar(false); }}
              disabled={createConversation.isPending}
              className="flex-1 bg-gradient-to-r from-primary to-[#FF7A52] text-white px-4 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all text-sm disabled:opacity-50"
            >
              {createConversation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              محادثة جديدة
            </button>
            <button onClick={() => setShowMobileSidebar(false)} className="md:hidden p-2 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg text-slate-500">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group relative flex items-center rounded-xl transition-colors ${
                  activeConvId === conv.id
                    ? "bg-primary/10"
                    : "hover:bg-slate-50 dark:hover:bg-slate-700/50"
                }`}
              >
                <button
                  onClick={() => { setActiveConvId(conv.id); setShowMobileSidebar(false); }}
                  className={`flex-1 text-start px-4 py-3 text-sm truncate ${
                    activeConvId === conv.id
                      ? "text-primary font-bold"
                      : "text-slate-600 dark:text-slate-300 font-medium"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {conv.is_pinned ? <Pin className="w-3.5 h-3.5 text-primary shrink-0" /> : <MessageCircle className="w-4 h-4 shrink-0" />}
                    <span className="truncate">{conv.title}</span>
                  </div>
                </button>
                <div className="opacity-0 group-hover:opacity-100 flex items-center gap-0.5 pe-2 transition-opacity">
                  <button
                    onClick={(e) => { e.stopPropagation(); togglePin.mutate(conv.id); }}
                    className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-400 hover:text-primary transition-colors"
                    title={conv.is_pinned ? "إلغاء التثبيت" : "تثبيت"}
                  >
                    {conv.is_pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleteConfirmId(conv.id); }}
                    className="p-1 rounded-md hover:bg-red-50 dark:hover:bg-red-500/10 text-slate-400 hover:text-red-500 transition-colors"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
            {conversations.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-8 px-4">ابدأ محادثة جديدة مع سند</p>
            )}
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <div className="h-16 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between px-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md shrink-0">
            <div className="flex items-center gap-3">
              <button onClick={() => setShowMobileSidebar(true)} className="md:hidden p-2 -ms-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-500 transition-colors">
                <Menu className="w-5 h-5" />
              </button>
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-[#FF7A52] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 dark:text-white text-sm">المساعد سند</h3>
                <p className="text-xs text-slate-500">مساعدك الذكي في نظام ميلن</p>
              </div>
            </div>
            <button
              onClick={() => { createConversation.mutate(); }}
              disabled={createConversation.isPending}
              className="md:hidden bg-primary text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              {createConversation.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
              جديدة
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {!activeConvId && messages.length === 0 && !streaming && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/20 to-[#FF7A52]/20 flex items-center justify-center mb-6">
                  <Bot className="w-10 h-10 text-primary" />
                </div>
                <h3 className="text-xl font-black text-slate-800 dark:text-white mb-2">مرحباً {user?.full_name}! أنا سند</h3>
                <p className="text-slate-500 max-w-md text-sm mb-8">
                  مساعدك الذكي في نظام ميلن. اسألني عن التذاكر، العملاء، أو أي شيء يخص الدعم الفني.
                </p>

                {stats && (
                  <div className="flex gap-4 mb-8 flex-wrap justify-center">
                    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 min-w-[120px] text-center">
                      <div className="text-2xl font-black text-primary">{stats.tickets_today ?? 0}</div>
                      <div className="text-xs text-slate-500 font-bold mt-0.5">تذاكر اليوم</div>
                    </div>
                    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 min-w-[120px] text-center">
                      <div className="text-2xl font-black text-red-500">{stats.overdue_tickets ?? 0}</div>
                      <div className="text-xs text-slate-500 font-bold mt-0.5">متأخرة عن SLA</div>
                    </div>
                    <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 min-w-[120px] text-center">
                      <div className="text-2xl font-black text-emerald-500">{(stats.avg_resolution_hours ?? 0).toFixed(1)}</div>
                      <div className="text-xs text-slate-500 font-bold mt-0.5">متوسط الحل (ساعة)</div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-lg w-full">
                  {typeof dynamicSuggestions[0] === "string" ? (
                    (dynamicSuggestions as string[]).map((q) => (
                      <button
                        key={q}
                        onClick={() => { setInput(q); inputRef.current?.focus(); }}
                        className="text-start text-sm p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-primary/5 transition-colors font-medium"
                      >
                        {q}
                      </button>
                    ))
                  ) : (
                    (dynamicSuggestions as { icon: React.ElementType; text: string; color: string }[]).map((s) => (
                      <button
                        key={s.text}
                        onClick={() => { setInput(s.text); inputRef.current?.focus(); }}
                        className="text-start text-sm p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-primary/5 transition-colors font-medium flex items-center gap-2"
                      >
                        <s.icon className={`w-4 h-4 shrink-0 ${s.color}`} />
                        <span>{s.text}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}
              >
                <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
                  msg.role === "user"
                    ? "bg-primary text-white rounded-br-md"
                    : "bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-bl-md"
                }`}>
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                </div>
              </motion.div>
            ))}

            {streaming && streamText && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-end">
                <div className="max-w-[80%] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-bl-md px-4 py-3">
                  <p className="text-sm whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">{streamText}<span className="animate-pulse">▌</span></p>
                </div>
              </motion.div>
            )}

            {streaming && !streamText && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex justify-end">
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3">
                  <div className="flex gap-1.5">
                    <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: "0ms" }} />
                    <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: "150ms" }} />
                    <div className="w-2 h-2 rounded-full bg-primary/60 animate-bounce" style={{ animationDelay: "300ms" }} />
                  </div>
                </div>
              </motion.div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 border-t border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shrink-0">
            <div className="max-w-3xl mx-auto bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden focus-within:ring-2 focus-within:ring-primary/20 transition-all">
              <textarea
                ref={inputRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="اسأل سند عن أي شيء..."
                disabled={streaming}
                className="w-full bg-transparent border-none p-4 text-sm focus:outline-none resize-none outline-none dark:text-white placeholder:text-slate-400"
              />
              <div className="flex justify-between items-center px-4 pb-3">
                <span className="text-xs text-slate-400">اضغط Enter للإرسال</span>
                <button
                  onClick={handleSend}
                  disabled={!input.trim() || streaming}
                  className="bg-primary hover:bg-primary/90 disabled:opacity-50 text-white rounded-xl px-5 py-2 text-sm font-bold flex items-center gap-2 transition-colors"
                >
                  <span>إرسال</span>
                  <Send className="w-4 h-4 rtl:-scale-x-100" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <AnimatePresence>
        {deleteConfirmId && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={() => setDeleteConfirmId(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] max-w-[90vw] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl z-50 p-6 border border-slate-200 dark:border-slate-700 text-right"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                  <Trash2 className="w-5 h-5 text-red-500" />
                </div>
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">حذف المحادثة</h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">هل أنت متأكد من حذف هذه المحادثة؟ سيتم حذف جميع الرسائل نهائياً.</p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setDeleteConfirmId(null)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                  إلغاء
                </button>
                <button
                  onClick={() => deleteConfirmId && deleteConversation.mutate(deleteConfirmId)}
                  className="bg-red-500 text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-red-500/20 hover:bg-red-600 transition-all flex items-center gap-2"
                >
                  حذف المحادثة
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
