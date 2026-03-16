import React, { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Bot, Send, Plus, MessageCircle, Trash2, Sparkles } from "lucide-react";
import { apiFetch, apiStream } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface Conversation {
  id: number;
  title: string;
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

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
    } catch (e: any) {
      setStreaming(false);
      setStreamText("");
      queryClient.setQueryData<Message[]>(["copilot-messages", convId], (old = []) => [
        ...old,
        { id: Date.now() + 1, role: "assistant", content: `عذراً، حدث خطأ: ${e.message}`, created_at: new Date().toISOString() },
      ]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="h-full flex flex-col relative -mx-4 md:-mx-6 lg:-mx-8 -my-4 md:-my-6 lg:-my-8">
      <div className="flex flex-1 overflow-hidden">
        <aside className="hidden md:flex w-72 flex-col bg-white dark:bg-slate-800 border-e border-slate-200 dark:border-slate-700 shrink-0">
          <div className="p-4 border-b border-slate-100 dark:border-slate-700">
            <button
              onClick={() => createConversation.mutate()}
              className="w-full bg-gradient-to-r from-primary to-[#FF7A52] text-white px-4 py-2.5 rounded-xl font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/25 hover:shadow-primary/40 transition-all text-sm"
            >
              <Plus className="w-4 h-4" />
              محادثة جديدة
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => setActiveConvId(conv.id)}
                className={`w-full text-start px-4 py-3 rounded-xl text-sm transition-colors truncate ${
                  activeConvId === conv.id
                    ? "bg-primary/10 text-primary font-bold"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 font-medium"
                }`}
              >
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span className="truncate">{conv.title}</span>
                </div>
              </button>
            ))}
            {conversations.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-8 px-4">ابدأ محادثة جديدة مع سند</p>
            )}
          </div>
        </aside>

        <div className="flex-1 flex flex-col min-w-0">
          <div className="h-16 border-b border-slate-200 dark:border-slate-700 flex items-center px-6 bg-white/80 dark:bg-slate-900/80 backdrop-blur-md shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-[#FF7A52] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div>
                <h3 className="font-bold text-slate-800 dark:text-white text-sm">المساعد سند</h3>
                <p className="text-xs text-slate-500">مساعدك الذكي في نظام ميلن</p>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {!activeConvId && messages.length === 0 && !streaming && (
              <div className="flex flex-col items-center justify-center h-full text-center">
                <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/20 to-[#FF7A52]/20 flex items-center justify-center mb-6">
                  <Bot className="w-10 h-10 text-primary" />
                </div>
                <h3 className="text-xl font-black text-slate-800 dark:text-white mb-2">مرحباً {user?.full_name}! أنا سند 👋</h3>
                <p className="text-slate-500 max-w-md text-sm">
                  مساعدك الذكي في نظام ميلن. اسألني عن التذاكر، العملاء، أو أي شيء يخص الدعم الفني.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-8 max-w-lg w-full">
                  {[
                    "كم عدد التذاكر المفتوحة اليوم؟",
                    "اقترح رداً على عميل غاضب",
                    "ما هي أكثر المشاكل تكراراً؟",
                    "ساعدني في صياغة رد احترافي",
                  ].map((q) => (
                    <button
                      key={q}
                      onClick={() => { setInput(q); inputRef.current?.focus(); }}
                      className="text-start text-sm p-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-primary/30 hover:bg-primary/5 transition-colors font-medium"
                    >
                      {q}
                    </button>
                  ))}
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
    </div>
  );
}
