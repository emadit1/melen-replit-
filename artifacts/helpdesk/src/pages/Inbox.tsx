import React, { useState, useEffect, useRef, useCallback } from "react";
import { useListUsers } from "@workspace/api-client-react";
import type { WaMessage, User } from "@workspace/api-client-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Send, CheckCircle2, UserCircle, MoreVertical, MessageCircle, Lock, ArrowRight, Ticket as TicketIcon, UserCog, Briefcase, FlaskConical, Loader2, CheckCheck, X, Plus, Bot } from "lucide-react";
import { formatRelativeTime, cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";
import { apiFetch } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" });
  } catch {
    return "";
  }
}

interface ConversationRow {
  phone: string;
  name?: string | null;
  last_message?: string | null;
  last_message_time?: string | null;
  unread_count?: number;
  conv_status?: string | null;
  assigned_to?: number | null;
  assigned_to_name?: string | null;
}

function formatDateHeader(iso: string) {
  try {
    const d = new Date(iso);
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff < 86400000 && d.getDate() === now.getDate()) return "اليوم";
    if (diff < 172800000) return "أمس";
    return d.toLocaleDateString("ar-SA", { day: "numeric", month: "short" });
  } catch {
    return "";
  }
}

type InboxChannel = "whatsapp" | "telegram";

export default function Inbox() {
  const [channel, setChannel] = useState<InboxChannel>("whatsapp");
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: waConversations, isLoading: waLoading } = useQuery({
    queryKey: ["wa-messages"],
    queryFn: () => apiFetch<ConversationRow[]>("/wa/messages"),
    enabled: channel === "whatsapp",
  });
  const { data: tgConversations, isLoading: tgLoading } = useQuery({
    queryKey: ["telegram-messages"],
    queryFn: () => apiFetch<ConversationRow[]>("/telegram/messages"),
    enabled: channel === "telegram",
  });

  const conversations = channel === "whatsapp" ? waConversations : tgConversations;
  const isLoading = channel === "whatsapp" ? waLoading : tgLoading;

  const [selectedConv, setSelectedConv] = useState<string | null>(null);
  const [msgText, setMsgText] = useState("");
  const [sending, setSending] = useState(false);
  const [pendingPhone, setPendingPhone] = useState<string | null>(null);
  const [location, navigateWouter] = useLocation();
  const [simulating, setSimulating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [showCreateTicket, setShowCreateTicket] = useState(false);
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [showAssignDropdown, setShowAssignDropdown] = useState(false);
  const [assigningTo, setAssigningTo] = useState<number | null>(null);
  const [showHeaderMenu, setShowHeaderMenu] = useState(false);
  const [convStatusLoading, setConvStatusLoading] = useState(false);
  const [convertTicketError, setConvertTicketError] = useState<string | null>(null);
  const navigate = navigateWouter;

  const { data: waChatMessages, isLoading: waChatLoading } = useQuery({
    queryKey: ["wa-messages", selectedConv],
    queryFn: () => apiFetch<WaMessage[]>(`/wa/messages/${encodeURIComponent(selectedConv!)}`),
    enabled: channel === "whatsapp" && !!selectedConv,
    refetchInterval: 5000,
  });
  const { data: tgChatMessages, isLoading: tgChatLoading } = useQuery({
    queryKey: ["telegram-messages", selectedConv],
    queryFn: () => apiFetch<WaMessage[]>(`/telegram/messages/${encodeURIComponent(selectedConv!)}`),
    enabled: channel === "telegram" && !!selectedConv,
    refetchInterval: 5000,
  });

  const chatMessages = channel === "whatsapp" ? waChatMessages : tgChatMessages;
  const chatLoading = channel === "whatsapp" ? waChatLoading : tgChatLoading;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    if (chatMessages && chatMessages.length > 0) scrollToBottom();
  }, [chatMessages, scrollToBottom]);

  useEffect(() => {
    setSelectedConv(null);
  }, [channel]);

  const handleSimulate = async () => {
    setSimulating(true);
    try {
      if (channel === "whatsapp") {
        const result = await apiFetch<{ from_number: string }>("/wa/simulate-incoming", { method: "POST" });
        await queryClient.invalidateQueries({ queryKey: ["wa-messages"] });
        if (result?.from_number) setSelectedConv(result.from_number);
      } else {
        const result = await apiFetch<{ chat_id?: string }>("/telegram/simulate-incoming", { method: "POST" });
        await queryClient.invalidateQueries({ queryKey: ["telegram-messages"] });
        if (result?.chat_id != null && result.chat_id !== "") setSelectedConv(String(result.chat_id));
      }
    } catch (e) {
      console.error("Simulate failed:", e);
    } finally {
      setSimulating(false);
    }
  };

  const handleSend = useCallback(async () => {
    if (!msgText.trim() || !selectedConv || sending) return;
    const text = msgText.trim();
    setMsgText("");
    setSending(true);
    try {
      if (channel === "whatsapp") {
        await apiFetch("/wa/send", {
          method: "POST",
          body: JSON.stringify({ phone: selectedConv, message: text }),
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["wa-messages", selectedConv] }),
          queryClient.invalidateQueries({ queryKey: ["wa-messages"] }),
        ]);
      } else {
        const tgResult = await apiFetch<{ warning?: string }>("/telegram/send", {
          method: "POST",
          body: JSON.stringify({ chat_id: String(selectedConv), message: text }),
        });
        if (tgResult?.warning) {
          toast({
            title: "تم حفظ الرسالة في النظام",
            description: `لم يُرسل عبر بوت تليجرام: ${tgResult.warning}`,
          });
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["telegram-messages", selectedConv] }),
          queryClient.invalidateQueries({ queryKey: ["telegram-messages"] }),
        ]);
      }
    } catch (e) {
      console.error("Send failed:", e);
      setMsgText(text);
    } finally {
      setSending(false);
    }
  }, [msgText, selectedConv, sending, channel, queryClient]);

  /** Enter يرسل؛ Shift+Enter سطر جديد. يدعم e.code وkeyCode لبعض لوحات المفاتيح العربية/ويندوز */
  const handleComposerKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.shiftKey) return;
      if (e.nativeEvent.isComposing) return;
      const ne = e.nativeEvent as KeyboardEvent;
      const isEnter =
        e.key === "Enter" ||
        e.code === "Enter" ||
        e.code === "NumpadEnter" ||
        ne.keyCode === 13;
      if (!isEnter) return;
      e.preventDefault();
      e.stopPropagation();
      void handleSend();
    },
    [handleSend],
  );

  const { data: usersRaw } = useListUsers();
  const usersList: User[] = Array.isArray(usersRaw)
    ? usersRaw
    : (usersRaw as unknown as { users?: User[] })?.users || [];

  const handleToggleConversationStatus = async () => {
    if (!selectedConv || convStatusLoading) return;
    const next = selectedData?.conv_status === "closed" ? "open" : "closed";
    setConvStatusLoading(true);
    try {
      const path =
        channel === "whatsapp"
          ? `/wa/conversations/${encodeURIComponent(selectedConv)}/status`
          : `/telegram/conversations/${encodeURIComponent(selectedConv)}/status`;
      await apiFetch(path, {
        method: "PATCH",
        body: JSON.stringify({ status: next }),
      });
      await queryClient.invalidateQueries({ queryKey: [channel === "whatsapp" ? "wa-messages" : "telegram-messages"] });
      await queryClient.invalidateQueries({ queryKey: [channel === "whatsapp" ? "wa-messages" : "telegram-messages", selectedConv] });
    } catch (e) {
      console.error("Toggle conversation status failed:", e);
    } finally {
      setConvStatusLoading(false);
    }
  };

  const handleConvertToTicket = async () => {
    if (!selectedConv || creatingTicket) return;
    setCreatingTicket(true);
    setConvertTicketError(null);
    try {
      const lastMessages = chatMessages?.slice(-5).map(m => m.body).join("\n") || "";
      const ticket = await apiFetch<{ id: number }>("/tickets", {
        method: "POST",
        body: JSON.stringify({
          subject:
            channel === "telegram"
              ? `محادثة تليجرام - ${selectedData?.name || selectedConv}`
              : `محادثة واتساب - ${selectedData?.name || selectedConv}`,
          customer_name: selectedData?.name || (channel === "telegram" ? "عميل تليجرام" : "عميل واتساب"),
          customer_phone: selectedConv,
          channel: channel === "telegram" ? "telegram" : "whatsapp",
          description: lastMessages || "تم التحويل من صندوق الوارد",
          priority: "normal",
        }),
      });
      if (ticket?.id) {
        navigate(`/tickets?selected=${ticket.id}`);
      }
      setShowCreateTicket(false);
    } catch (e) {
      console.error("Create ticket failed:", e);
      setConvertTicketError(e instanceof Error ? e.message : "فشل إنشاء التذكرة");
    } finally {
      setCreatingTicket(false);
    }
  };

  const handleAssignTo = async (userId: number) => {
    if (!selectedConv) return;
    setAssigningTo(userId);
    try {
      const path =
        channel === "whatsapp"
          ? `/wa/conversations/${encodeURIComponent(selectedConv)}/assign`
          : `/telegram/conversations/${encodeURIComponent(selectedConv)}/assign`;
      await apiFetch(path, {
        method: "PATCH",
        body: JSON.stringify({ assigned_to: userId }),
      });
      await queryClient.invalidateQueries({ queryKey: [channel === "whatsapp" ? "wa-messages" : "telegram-messages"] });
      await queryClient.invalidateQueries({ queryKey: [channel === "whatsapp" ? "wa-messages" : "telegram-messages", selectedConv] });
      setShowAssignDropdown(false);
      setShowHeaderMenu(false);
    } catch (e) {
      console.error("Assign failed:", e);
    } finally {
      setAssigningTo(null);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const phone = params.get("phone");
    const ch = params.get("channel");
    if (ch === "telegram") setChannel("telegram");
    if (ch === "whatsapp") setChannel("whatsapp");
    if (phone) setPendingPhone(phone);
  }, [location]);

  useEffect(() => {
    if (pendingPhone && conversations && conversations.length > 0) {
      const match = conversations.find(c => c.phone === pendingPhone || c.phone?.includes(pendingPhone));
      if (match) setSelectedConv(match.phone);
      setPendingPhone(null);
    }
  }, [pendingPhone, conversations]);

  const selectedData = conversations?.find(c => c.phone === selectedConv);

  const filteredConversations = conversations?.filter(c => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (c.name?.toLowerCase().includes(q)) || c.phone?.includes(q) || c.last_message?.toLowerCase().includes(q);
  });

  const renderMessage = (msg: WaMessage, idx: number) => {
    if (msg.is_note) {
      return (
        <div key={msg.id} className="flex justify-center w-full my-3">
          <div className="bg-amber-50/90 dark:bg-amber-500/10 backdrop-blur-sm border border-amber-200 dark:border-amber-500/20 rounded-xl p-3 max-w-[80%] flex gap-3 shadow-sm">
            <div className="w-1 h-auto bg-amber-500 rounded-full shrink-0" />
            <div>
              <p className="text-xs font-bold text-amber-700 dark:text-amber-500 mb-1 flex items-center gap-1">
                <Lock className="w-3 h-3" /> ملاحظة داخلية {msg.assigned_to_name ? `- ${msg.assigned_to_name}` : ""}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">{msg.body}</p>
            </div>
          </div>
        </div>
      );
    }

    const isOut = msg.direction === "out";

    return (
      <motion.div
        key={msg.id}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: Math.min(idx * 0.03, 0.3) }}
        className={cn("flex gap-2 w-full max-w-[85%] md:max-w-[70%]", isOut && "ms-auto flex-row-reverse")}
      >
        <div className={cn(
          "p-3 rounded-2xl shadow-sm relative",
          isOut
            ? "bg-[#E85C36] text-white rounded-tl-sm shadow-md"
            : "bg-white dark:bg-slate-800 rounded-tr-sm border border-slate-100 dark:border-slate-700"
        )}>
          <p className={cn("text-[13px] leading-relaxed whitespace-pre-wrap", !isOut && "text-slate-800 dark:text-slate-200")}>
            {msg.body}
          </p>
          <div className={cn("flex items-center justify-end gap-1 mt-1 text-[10px]", isOut ? "text-white/70" : "text-slate-400")}>
            <span>{formatTime(msg.created_at)}</span>
            {isOut && <CheckCheck className={cn("w-3 h-3", msg.is_read ? "text-blue-200" : "text-white/50")} />}
          </div>
        </div>
      </motion.div>
    );
  };

  const groupedMessages = () => {
    if (!chatMessages) return [];
    const groups: { date: string; messages: WaMessage[] }[] = [];
    let currentDate = "";
    for (const msg of chatMessages) {
      const d = msg.created_at?.split("T")[0] ?? "";
      if (d !== currentDate) {
        currentDate = d;
        groups.push({ date: d, messages: [msg] });
      } else {
        groups[groups.length - 1].messages.push(msg);
      }
    }
    return groups;
  };

  return (
    <div className="flex h-[calc(100vh-140px)] bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden -m-2 md:m-0">

      {/* Panel 1: Conversation List */}
      <div className={cn("w-full md:w-80 lg:w-96 flex-col border-e border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0B1120] shrink-0", selectedConv ? "hidden md:flex" : "flex")}>
        <div className="p-4 md:p-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 mb-4 border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setChannel("whatsapp")}
              className={cn(
                "flex-1 py-2 rounded-lg text-xs font-bold transition-all",
                channel === "whatsapp"
                  ? "bg-white dark:bg-slate-700 text-primary shadow-sm"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300",
              )}
            >
              واتساب
            </button>
            <button
              type="button"
              onClick={() => setChannel("telegram")}
              className={cn(
                "flex-1 py-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1",
                channel === "telegram"
                  ? "bg-white dark:bg-slate-700 text-sky-600 shadow-sm"
                  : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300",
              )}
            >
              <Bot className="w-3.5 h-3.5" />
              تليجرام
            </button>
          </div>
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-black text-slate-800 dark:text-white">صندوق الوارد</h2>
            <div className="flex items-center gap-2">
              <button
                onClick={handleSimulate}
                disabled={simulating}
                className="bg-amber-50 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/30 transition-colors disabled:opacity-50"
                title="محاكاة رسالة واردة جديدة"
              >
                {simulating ? <Loader2 className="w-3 h-3 animate-spin" /> : <FlaskConical className="w-3 h-3" />}
                اختبار
              </button>
              <div className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-500/30">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                متصل
              </div>
            </div>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
            <input
              type="text"
              placeholder="بحث في المحادثات..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 ps-10 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none shadow-sm transition-all text-slate-700 dark:text-slate-200"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1 scroll-smooth">
          {isLoading ? (
            <div className="p-8 flex justify-center"><div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" /></div>
          ) : filteredConversations?.map((conv, i) => (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              key={conv.phone}
              onClick={() => setSelectedConv(conv.phone)}
              className={cn(
                "p-3 rounded-xl cursor-pointer transition-all flex gap-3 group relative overflow-hidden",
                selectedConv === conv.phone
                  ? "bg-primary/10 border-primary/30"
                  : "hover:bg-white dark:hover:bg-slate-800 border-transparent hover:shadow-sm"
              )}
            >
              <div className="relative shrink-0">
                <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center border-2 border-white dark:border-slate-800 shadow-sm overflow-hidden">
                  <UserCircle className="w-7 h-7 text-slate-400" />
                </div>
                {(conv.unread_count ?? 0) > 0 && (
                  <span className="absolute -top-1 -end-1 w-5 h-5 bg-primary text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-md">
                    {conv.unread_count ?? 0}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex justify-between items-center mb-1">
                  <h4 className={cn("text-sm truncate", (conv.unread_count ?? 0) > 0 ? "font-bold text-slate-900 dark:text-white" : "font-semibold text-slate-700 dark:text-slate-300")}>
                    {conv.name || conv.phone}
                  </h4>
                  <span className={cn("text-[10px] whitespace-nowrap font-medium", (conv.unread_count ?? 0) > 0 ? "text-primary font-bold" : "text-slate-500")}>
                    {formatRelativeTime(conv.last_message_time)}
                  </span>
                </div>
                <p className={cn("text-xs truncate max-w-[90%]", (conv.unread_count ?? 0) > 0 ? "font-bold text-slate-800 dark:text-slate-200" : "text-slate-500")}>
                  {conv.last_message}
                </p>
              </div>
            </motion.div>
          ))}
          {(!filteredConversations || filteredConversations.length === 0) && !isLoading && (
            <div className="text-center py-12 text-slate-500 space-y-4">
              <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-2">
                <MessageCircle className="w-8 h-8 text-slate-300 dark:text-slate-600" />
              </div>
              <p className="font-bold text-slate-700 dark:text-slate-300">لا توجد محادثات بعد</p>
              <p className="text-xs text-slate-400 max-w-[200px] mx-auto">
                {channel === "telegram"
                  ? "اضبط البوت من الإعدادات أو اضغط اختبار لمحاكاة رسالة تليجرام"
                  : 'اربط واتساب أو اضغط "اختبار" لمحاكاة رسالة واردة'}
              </p>
              <button
                onClick={handleSimulate}
                disabled={simulating}
                className="mx-auto bg-gradient-to-l from-primary to-[#FF7A52] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all disabled:opacity-50 text-sm"
              >
                {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
                محاكاة رسالة واردة
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Panel 2: Chat Area */}
      <div className={cn("flex-1 flex flex-col relative", !selectedConv ? "hidden md:flex" : "flex")}>
        <div className="absolute inset-0 pointer-events-none opacity-[0.04] dark:opacity-[0.03]" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M30 5 L55 30 L30 55 L5 30 Z' fill='none' stroke='%23888' stroke-width='0.5'/%3E%3Ccircle cx='30' cy='30' r='3' fill='%23888' opacity='0.3'/%3E%3C/svg%3E")`, backgroundSize: '60px 60px' }} />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-50/80 via-white/60 to-slate-50/80 dark:from-slate-950/80 dark:via-slate-900/60 dark:to-slate-950/80 pointer-events-none" />

        {selectedConv ? (
          <>
            <div className="h-16 px-4 md:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-between sticky top-0 z-10 shadow-sm">
              <div className="flex items-center gap-3">
                <button onClick={() => setSelectedConv(null)} className="md:hidden p-2 text-slate-500 hover:bg-slate-100 rounded-lg">
                  <ArrowRight className="w-5 h-5" />
                </button>
                <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center border border-slate-300 dark:border-slate-600">
                  <UserCircle className="w-6 h-6 text-slate-500" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">{selectedData?.name || selectedConv}</h3>
                  <p className="text-xs text-slate-500 font-medium" dir="ltr">{selectedConv}</p>
                </div>
              </div>
              <div className="flex items-center gap-1 md:gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleToggleConversationStatus}
                  disabled={convStatusLoading}
                  className={cn(
                    "px-3 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5 border",
                    selectedData?.conv_status === "closed"
                      ? "bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-400 border-amber-200 dark:border-amber-500/30 hover:bg-amber-100 dark:hover:bg-amber-500/20"
                      : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20",
                    convStatusLoading && "opacity-60 pointer-events-none",
                  )}
                >
                  {convStatusLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{selectedData?.conv_status === "closed" ? "إعادة فتح" : "إغلاق"}</span>
                </button>
                <div className="relative lg:hidden">
                  <button
                    type="button"
                    onClick={() => setShowHeaderMenu((v) => !v)}
                    className="p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                    aria-expanded={showHeaderMenu}
                    aria-haspopup="menu"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>
                  <AnimatePresence>
                    {showHeaderMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        className="absolute end-0 top-full mt-1 w-60 max-w-[85vw] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-[60] overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setConvertTicketError(null);
                            setShowCreateTicket(true);
                            setShowHeaderMenu(false);
                          }}
                          className="w-full text-start px-3 py-2.5 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 border-b border-slate-100 dark:border-slate-700"
                        >
                          <TicketIcon className="w-4 h-4 text-primary shrink-0" />
                          تحويل لتذكرة دعم
                        </button>
                        <div className="px-2 py-2 border-b border-slate-100 dark:border-slate-700 max-h-48 overflow-y-auto">
                          <p className="text-[10px] font-bold text-slate-400 uppercase px-1 mb-1">تعيين لموظف</p>
                          {usersList.length === 0 ? (
                            <div className="text-xs text-slate-400 px-1 py-2">جاري التحميل...</div>
                          ) : (
                            usersList.map((u) => (
                              <button
                                key={u.id}
                                type="button"
                                onClick={() => handleAssignTo(u.id)}
                                disabled={assigningTo === u.id}
                                className={cn(
                                  "w-full text-start px-2 py-2 rounded-lg text-sm flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-700/50",
                                  selectedData?.assigned_to === u.id && "bg-primary/5 text-primary font-bold",
                                )}
                              >
                                <span className="truncate">{u.full_name}</span>
                                {assigningTo === u.id ? <Loader2 className="w-3 h-3 animate-spin shrink-0" /> : null}
                                {selectedData?.assigned_to === u.id && assigningTo !== u.id ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
                                ) : null}
                              </button>
                            ))
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowHeaderMenu(false);
                            void handleToggleConversationStatus();
                          }}
                          className="w-full text-start px-3 py-2.5 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50"
                        >
                          {selectedData?.conv_status === "closed" ? "إعادة فتح المحادثة" : "إغلاق المحادثة"}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-3 relative z-10 scroll-smooth">
              {chatLoading ? (
                <div className="flex justify-center py-12">
                  <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
                </div>
              ) : chatMessages && chatMessages.length > 0 ? (
                groupedMessages().map(group => (
                  <React.Fragment key={group.date}>
                    <div className="flex justify-center my-4">
                      <span className="text-xs font-bold bg-white/80 dark:bg-slate-800/80 text-slate-500 px-3 py-1 rounded-lg backdrop-blur-md shadow-sm border border-slate-100 dark:border-slate-700">
                        {formatDateHeader(group.messages[0].created_at)}
                      </span>
                    </div>
                    {group.messages.map((msg, idx) => renderMessage(msg, idx))}
                  </React.Fragment>
                ))
              ) : (
                <div className="flex justify-center py-12 text-slate-400 text-sm">لا توجد رسائل في هذه المحادثة</div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-3 md:p-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 relative z-10 shrink-0">
              <div className="flex items-end gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-2 focus-within:ring-2 focus-within:ring-primary/20 transition-all shadow-inner">
                <textarea
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="اكتب رسالتك هنا..."
                  className="flex-1 bg-transparent border-none outline-none resize-none max-h-32 min-h-[40px] py-2.5 px-3 text-[13px] md:text-sm text-slate-700 dark:text-slate-200"
                  rows={1}
                />
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!msgText.trim() || sending}
                  className="w-10 h-10 md:w-11 md:h-11 rounded-xl bg-primary text-white flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed hover:bg-primary/90 transition-all mb-0.5 shadow-md shadow-primary/20 shrink-0 active:scale-95"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 md:w-5 md:h-5 rtl:-scale-x-100" />}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 relative z-10">
            <div className="w-24 h-24 bg-white/50 dark:bg-slate-800/50 backdrop-blur-sm rounded-full flex items-center justify-center mb-6 shadow-sm border border-slate-200 dark:border-slate-700">
              <MessageCircle className="w-10 h-10 text-slate-300 dark:text-slate-500" />
            </div>
            <h3 className="font-black text-xl text-slate-700 dark:text-slate-300">مرحباً بك في صندوق الوارد</h3>
            <p className="text-sm mt-2 font-medium max-w-xs text-center leading-relaxed">اختر محادثة من القائمة للبدء في الرد على استفسارات العملاء</p>
          </div>
        )}
      </div>

      {/* Panel 3: Info — يظهر من lg فما فوق؛ على الشاشات الأصغر تُستخدم قائمة ⋮ في رأس المحادثة */}
      <div className="w-72 min-w-[18rem] max-w-full hidden lg:flex flex-col border-s border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 overflow-hidden">
        {selectedConv ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-8">
            <div className="text-center pt-4">
              <div className="w-24 h-24 rounded-full bg-slate-100 dark:bg-slate-800 mx-auto mb-4 flex items-center justify-center border-4 border-slate-50 dark:border-slate-800/50 shadow-sm relative">
                <UserCircle className="w-12 h-12 text-slate-400" />
                <div className="absolute bottom-0 end-0 bg-white dark:bg-slate-900 rounded-full p-1 border border-slate-200 dark:border-slate-700 shadow-sm">
                  {channel === "telegram" ? (
                    <Bot className="w-4 h-4 text-sky-500" />
                  ) : (
                    <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/WhatsApp.svg/1200px-WhatsApp.svg.png" className="w-4 h-4" alt="whatsapp" />
                  )}
                </div>
              </div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-1">{selectedData?.name || "عميل غير مسجل"}</h3>
              <p className="text-sm font-mono text-slate-500 bg-slate-50 dark:bg-slate-800 py-1.5 px-3 rounded-lg inline-block border border-slate-100 dark:border-slate-700" dir="ltr">{selectedConv}</p>
            </div>

            <div className="space-y-4">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <div className="w-1 h-3 bg-primary rounded-full" />
                إجراءات سريعة
              </h4>
              <div className="space-y-2">
                {!showCreateTicket ? (
                  <button
                    onClick={() => { setConvertTicketError(null); setShowCreateTicket(true); }}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-primary/5 hover:border-primary/30 dark:hover:bg-slate-800 transition-all flex items-center justify-between shadow-sm group"
                  >
                    تحويل لتذكرة دعم
                    <TicketIcon className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors" />
                  </button>
                ) : (
                  <div className="border border-primary/30 rounded-xl p-3 bg-primary/5 dark:bg-primary/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-primary">تحويل لتذكرة دعم</span>
                      <button onClick={() => setShowCreateTicket(false)} className="p-1 hover:bg-white dark:hover:bg-slate-700 rounded-lg transition-colors">
                        <X className="w-3.5 h-3.5 text-slate-400" />
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      سيتم إنشاء تذكرة جديدة باسم "{selectedData?.name || selectedConv}" مع آخر رسائل المحادثة كوصف.
                    </p>
                    {convertTicketError && (
                      <p className="text-xs text-red-600 font-bold leading-relaxed">{convertTicketError}</p>
                    )}
                    <button
                      onClick={handleConvertToTicket}
                      disabled={creatingTicket}
                      className="w-full py-2 rounded-lg bg-primary text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-primary/90 transition-colors disabled:opacity-50 shadow-sm"
                    >
                      {creatingTicket ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                      {creatingTicket ? "جاري الإنشاء..." : "إنشاء التذكرة الآن"}
                    </button>
                  </div>
                )}

                <div className="relative">
                  <button
                    onClick={() => setShowAssignDropdown(!showAssignDropdown)}
                    className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-primary/5 hover:border-primary/30 dark:hover:bg-slate-800 transition-all flex items-center justify-between shadow-sm group"
                  >
                    تعيين لموظف آخر
                    <UserCog className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors" />
                  </button>
                  <AnimatePresence>
                    {showAssignDropdown && (
                      <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        className="absolute top-full start-0 end-0 mt-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-20 max-h-48 overflow-y-auto"
                      >
                        {usersList.length === 0 ? (
                          <div className="p-3 text-center text-xs text-slate-400">جاري التحميل...</div>
                        ) : (
                          usersList.map((u) => (
                            <button
                              key={u.id}
                              onClick={() => handleAssignTo(u.id)}
                              disabled={assigningTo === u.id}
                              className={cn(
                                "w-full text-start px-3 py-2.5 text-sm flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors first:rounded-t-xl last:rounded-b-xl",
                                selectedData?.assigned_to === u.id && "bg-primary/5 text-primary font-bold"
                              )}
                            >
                              <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center">
                                  <UserCircle className="w-4 h-4 text-slate-400" />
                                </div>
                                <span className="font-medium text-slate-700 dark:text-slate-300">{u.full_name}</span>
                              </div>
                              {assigningTo === u.id && <Loader2 className="w-3 h-3 animate-spin text-primary" />}
                              {selectedData?.assigned_to === u.id && assigningTo !== u.id && <CheckCircle2 className="w-3.5 h-3.5 text-primary" />}
                            </button>
                          ))
                        )}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <div className="w-1 h-3 bg-blue-500 rounded-full" />
                معلومات المحادثة
              </h4>
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700 text-sm space-y-3">
                <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-700/50">
                  <span className="text-slate-500">عدد الرسائل</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{chatMessages?.length ?? 0}</span>
                </div>
                <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-700/50">
                  <span className="text-slate-500">الحالة</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">{selectedData?.conv_status === "closed" ? "مغلقة" : "مفتوحة"}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">المعين</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{selectedData?.assigned_to_name || "—"}</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400">
            <Briefcase className="w-12 h-12 text-slate-200 dark:text-slate-700 mb-4" />
            <p className="text-sm font-medium leading-relaxed">حدد محادثة لعرض معلومات العميل والإجراءات المتاحة</p>
          </div>
        )}
      </div>
    </div>
  );
}
