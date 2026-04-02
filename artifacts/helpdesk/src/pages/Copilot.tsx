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

/** يزيل لاحقة `: { "error":` الطويلة بعد رسالة الخادم العربية */
function stripNestedJsonAfterColon(raw: string): string {
  const marker = "حدث خطأ في معالجة الرسالة:";
  const i = raw.indexOf(marker);
  if (i === -1) return raw;
  const rest = raw.slice(i + marker.length).trim();
  if (!rest.startsWith("{")) return raw;
  try {
    const j = JSON.parse(rest) as { error?: { message?: string }; message?: string };
    const inner = j.error?.message || j.message;
    if (inner && typeof inner === "string") {
      return `${marker} ${inner}`;
    }
  } catch {
    /* تجاهل */
  }
  const one = rest.replace(/\s+/g, " ").trim();
  return `${marker} ${one.length > 400 ? `${one.slice(0, 400)}…` : one}`;
}

/** يستخرج وصفاً قصيراً من جسم JSON الطويل (Gemini/Groq/OpenAI) */
function extractProviderErrorMessage(raw: string): string {
  const pre = stripNestedJsonAfterColon(raw);
  const t = pre.trim();
  if (t.startsWith("{")) {
    try {
      const j = JSON.parse(t) as { error?: { message?: string }; message?: string };
      if (j.error?.message && typeof j.error.message === "string") return j.error.message;
      if (typeof j.message === "string" && j.message.length < 800) return j.message;
    } catch {
      /* ليس JSON كاملاً */
    }
  }
  const nested = pre.match(/\{[\s\S]*"error"\s*:\s*\{[\s\S]*"message"\s*:\s*"([^"]{1,600})/);
  if (nested?.[1]) {
    return nested[1].replace(/\\n/g, "\n");
  }
  return pre;
}

/** يزيل أي `{` أو JSON مكسور يبقى في نص الخطأ — يمنع عرض «عذراً، { \» في الواجهة */
function scrubJsonArtifacts(s: string): string {
  const t = s.trim();
  if (!t) {
    return "تعذّر الاتصال بمزود الذكاء. تحقق من تشغيل الـ API ومفتاح Gemini.";
  }
  /** خطأ وُضع أمامه «عذراً،» ثم بقي JSON — شائع في تدفق الاستثناءات */
  if (/^عذراً،\s*[\{\[]/.test(t) || /^تعذّر[^،]*،\s*[\{\[]/.test(t)) {
    return "تعذّر إكمال الرد. تحقق من مفتاح Gemini وتشغيل الـ API، أو جرّب محادثة أقصر.";
  }
  if (t.startsWith("{") || t.startsWith("[")) {
    try {
      const j = JSON.parse(t) as {
        error?: { message?: unknown; code?: unknown; status?: unknown; details?: unknown };
        message?: unknown;
      };
      const em = j.error?.message;
      if (typeof em === "string" && em.trim()) return em.length > 1200 ? `${em.slice(0, 1200)}…` : em;
      if (typeof j.message === "string" && j.message.trim()) return j.message.length > 1200 ? `${j.message.slice(0, 1200)}…` : j.message;
      if (j.error) {
        const bits: string[] = [];
        if (j.error.status != null) bits.push(`status: ${String(j.error.status)}`);
        if (j.error.code != null) bits.push(`code: ${String(j.error.code)}`);
        if (j.error.details != null) {
          let d =
            typeof j.error.details === "string"
              ? j.error.details
              : JSON.stringify(j.error.details);
          if (d.length > 600) d = `${d.slice(0, 600)}…`;
          bits.push(d);
        }
        if (bits.length) return `Google API — ${bits.join(" | ")}`.slice(0, 1200);
        return (
          "Google API — لم يُرفق وصف نصي للخطأ؛ غالباً النموذج غير متاح لهذا المفتاح أو الطلب مرفوض. " +
          "جرّب COPILOT_GEMINI_MODEL=gemini-2.0-flash أو راجع Google AI Studio."
        );
      }
    } catch {
      /* ليس JSON كاملاً */
    }
    const quoted = t.match(/"message"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    if (quoted?.[1]) return quoted[1].replace(/\\n/g, "\n").slice(0, 1200);
    return (
      "تعذّر استخراج نص الخطأ من رد المزود (JSON غير متوقع). " +
      "افتح طرفية الـ API وابحث عن [copilot/messages] لمعرفة السبب — لا يُفترض دائماً أن المفتاح خاطئ."
    );
  }
  if (/^[\{\[\\]/.test(t) || (t.length < 24 && /[\{\[]/.test(t))) {
    return "تعذّر إكمال الرد. تحقق من المفتاح والشبكة، أو جرّب محادثة جديدة.";
  }
  return s;
}

/** رسالة مساعد قديمة في DB — لا نعرض نصوص تصحيح تقنية كأنها رد سند */
function sanitizeAssistantContentForDisplay(content: string): string {
  const c = content.trim();
  if (/^عذراً،\s*[\{\[\\]/.test(c) || /^عذراً،\s*\{/.test(c)) {
    return "لم يُحفظ هذا الرد بشكل صحيح سابقاً. أرسل رسالة جديدة.";
  }
  if (/JSON غير متوقع|طرفية الـ API|\[copilot\/messages\]|استخراج نص الخطأ من رد المزود/i.test(c)) {
    return "حدث خطأ سابقاً مع المساعد — جرّب إرسال رسالة جديدة بعد التأكد من تشغيل الـ API.";
  }
  return content;
}

/** يُعرض في شريط تنبيه فقط — ليس كفقاعة مساعد */
function userVisibleCopilotFailure(raw: string): string {
  const s = scrubJsonArtifacts(formatCopilotUserError(raw)).trim();
  if (!s) {
    return "لم يكتمل الرد. تحقق أن خادم الـ API يعمل على المنفذ 8080 (نفس الجلسة التي تشغّل فيها Vite).";
  }
  /**
   * لا تُستبدل رسائل الخادم المفيدة: كان نمط "استجابة خطأ بدون رسالة نصية" يطابق نصاً داخل
   * `scrubJsonArtifacts` نفسه فيُخفى سبب Google الحقيقي ويظهر تنبيه عام فقط.
   */
  if (
    /Gemini\s*\(/i.test(s) ||
    /Google (Gemini )?API —/i.test(s) ||
    s.includes("تجاوزت حصة") ||
    s.includes("مفتاح Google") ||
    s.includes("الخادم الخلفي غير يعمل") ||
    s.includes("انتهت جلسة") ||
    s.includes("Failed to fetch") ||
    s.includes("ECONNREFUSED")
  ) {
    return s.length > 420 ? `${s.slice(0, 417)}…` : s;
  }
  if (/تعذّر استخراج نص الخطأ من رد المزود/i.test(s) && /JSON غير متوقع/i.test(s)) {
    return "لم يكتمل الرد من مزود الذكاء. تحقق من AI_INTEGRATIONS_GEMINI_API_KEY في .env وأن الـ API يعمل على 8080.";
  }
  if (/JSON غير متوقع|طرفية الـ API|\[copilot\/messages\]/i.test(s)) {
    return "لم يكتمل الرد. تحقق من تشغيل الـ API على 8080 ثم أعد المحاولة.";
  }
  return s.length > 360 ? `${s.slice(0, 357)}…` : s;
}

/** يختصر أخطاء مزود الذكاء دون إخفاء السبب الحقيقي (كان `{"error"` يُصنَّف كل الأخطاء كـ «حد استخدام») */
function formatCopilotUserError(raw: string): string {
  const readable = extractProviderErrorMessage(raw);
  let text = readable.length < raw.length ? readable : raw;

  if (
    text.includes("الخادم الخلفي غير يعمل") ||
    (text.includes("8080") && text.includes("README"))
  ) {
    return (
      "انقطع الاتصال بالخادم مؤقتاً (غالباً الـ API توقف أو انتهت مهلة طلب طويل). " +
      "جرّب: تحديث الصفحة، ثم إن لزم أعد تشغيل الـ API على المنفذ 8080. " +
      "إذا ظهرت صفحة الدخول وكلمة المرور صحيحة، سجّل دخولك من جديد."
    );
  }
  if (text.includes("غير مصرح") || text.includes("401")) {
    return "انتهت جلسة تسجيل الدخول. سجّل الخروج ثم ادخل من جديد من صفحة الدخول.";
  }
  const low = text.toLowerCase();
  if (
    low.includes("failed to fetch") ||
    low.includes("networkerror") ||
    low.includes("load failed") ||
    low.includes("econnrefused")
  ) {
    return "تعذر الوصول للخادم مؤقتاً. تحقق أن الـ API يعمل على http://127.0.0.1:8080 ثم حدّث الصفحة.";
  }
  if (
    low.includes("429") ||
    low.includes("quota") ||
    low.includes("exceeded your current quota") ||
    low.includes("resource_exhausted")
  ) {
    return (
      "تجاوزت حصة Google Gemini أو حد الطلبات. هذا من حساب Google وليس من برومبت سند. " +
      "الحلول: الانتظار ثم الإعادة، أو مراجعة الفوترة في Google AI Studio، " +
      "أو أضف في .env مفتاح Groq أو xAI (GROQ_API_KEY / XAI_API_KEY)، " +
      "أو من «إعدادات الذكاء → توجيه المهام» غيّر مهمة «المساعد سند» إلى نموذج آخر مع مفتاح صالح."
    );
  }
  if (text.includes("تجاوزت حصة Google Gemini") || text.includes("مفتاح Google Gemini")) {
    return scrubJsonArtifacts(text.length > 900 ? `${text.slice(0, 900)}…` : text);
  }
  /** رسالة عربية واضحة من الخادم — اعرضها كما هي */
  if (text.includes("Gemini (") || text.includes("Grok") || text.includes("Groq") || text.includes("مفتاح")) {
    return scrubJsonArtifacts(text.length > 1200 ? `${text.slice(0, 1200)}…` : text);
  }
  /** فقط حطام JSON بالغ القصر (مثلاً `{` لوحده) — لا تُستبدل رسائل الخادم المفيدة */
  const tr = text.trim();
  if (tr.length <= 6 && /^[\{\[]\\]*$/.test(tr)) {
    text = "تعذّر عرض تفاصيل الخطأ. تحقق من تشغيل الـ API وأعد المحاولة.";
  } else if (text.length > 900) {
    text = `${text.slice(0, 900)}…`;
  }
  return scrubJsonArtifacts(text);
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
  /** خطأ آخر طلب — شريط أعلى المحادثة، لا يُحفظ كرد من سند */
  const [copilotError, setCopilotError] = useState<string | null>(null);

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
    mutationFn: (): Promise<Conversation> =>
      apiFetch<Conversation>("/copilot/conversations", { method: "POST" }),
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

  useEffect(() => {
    setCopilotError(null);
  }, [activeConvId]);

  const handleSend = async () => {
    if (!input.trim() || streaming) return;

    let convId = activeConvId;
    if (!convId) {
      const conv = await createConversation.mutateAsync();
      convId = conv.id;
    }

    const userMessage = input.trim();
    setInput("");
    setCopilotError(null);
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
      const raw = e instanceof Error ? e.message : "خطأ غير معروف";
      setCopilotError(userVisibleCopilotFailure(raw));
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
      <p className="shrink-0 px-4 md:px-6 lg:px-8 mb-3 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed rounded-xl border border-emerald-200/70 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/25 py-2.5">
        <span className="font-bold text-emerald-800 dark:text-emerald-300">سند</span> يستخدم تعليمات ميلن من الخادم (<span className="font-mono text-[11px]">SANAD_MELEN…</span>) — مكوّنة لتذاكرنا وصندوق الوارد وقاعدة المعرفة، وليست أدوات ProactAI الخارجية. بيانات الشركة من{" "}
        <span className="font-bold">الإعدادات → العلامة والشركة</span>.
      </p>
      <div className="flex flex-1 overflow-hidden min-h-0">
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

          {copilotError && (
            <div
              role="alert"
              className="shrink-0 mx-4 md:mx-6 mt-3 rounded-xl border border-red-200 dark:border-red-800/80 bg-red-50 dark:bg-red-950/40 px-4 py-3 flex items-start gap-3 text-start"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <p className="text-sm text-red-900 dark:text-red-100 leading-relaxed flex-1">{copilotError}</p>
              <button
                type="button"
                onClick={() => setCopilotError(null)}
                className="shrink-0 text-red-600 dark:text-red-400 hover:opacity-80 text-lg leading-none px-1"
                aria-label="إغلاق"
              >
                ×
              </button>
            </div>
          )}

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
                  <p className="text-sm whitespace-pre-wrap leading-relaxed">
                    {msg.role === "assistant" ? sanitizeAssistantContentForDisplay(msg.content) : msg.content}
                  </p>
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
