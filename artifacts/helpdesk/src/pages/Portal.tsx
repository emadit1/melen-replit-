import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { Search, Send, ArrowLeft, Clock, CheckCircle, AlertCircle, Loader2, Globe, Paperclip } from "lucide-react";

const API_BASE = import.meta.env.BASE_URL ? `${import.meta.env.BASE_URL}api` : "/api";

function getCompanySlug(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get("company") || "melen";
}

const statusLabels: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  open: { ar: "مفتوحة", en: "Open", color: "text-blue-600", bg: "bg-blue-50" },
  progress: { ar: "قيد المعالجة", en: "In Progress", color: "text-amber-600", bg: "bg-amber-50" },
  waiting: { ar: "بانتظار الرد", en: "Waiting", color: "text-purple-600", bg: "bg-purple-50" },
  closed: { ar: "مغلقة", en: "Closed", color: "text-green-600", bg: "bg-green-50" },
  resolved: { ar: "تم الحل", en: "Resolved", color: "text-green-600", bg: "bg-green-50" },
};

export default function Portal() {
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [ticketNumber, setTicketNumber] = useState("");
  const [orderNumber, setOrderNumber] = useState("");
  const [lookupMode, setLookupMode] = useState<"ticket" | "order">("order");
  const [phone, setPhone] = useState("");
  const [ticket, setTicket] = useState<any>(null);
  const [branding, setBranding] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const msgsEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isAr = lang === "ar";
  const companySlug = getCompanySlug();

  useEffect(() => {
    fetch(`${API_BASE}/portal/branding/${companySlug}`)
      .then(r => r.json())
      .then(d => setBranding(d))
      .catch(() => {});
  }, [companySlug]);

  useEffect(() => {
    msgsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [ticket?.notes]);

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/portal/lookup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(lookupMode === "order" ? { order_number: orderNumber } : { ticket_number: ticketNumber }),
          phone,
          company_slug: companySlug,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setTicket(data.ticket);
      if (data.branding) setBranding(data.branding);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleReply() {
    if (!replyText.trim() || !ticket) return;
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/portal/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_id: ticket.id,
          ticket_number: ticket.ticket_number,
          phone,
          content: replyText,
          company_slug: companySlug,
        }),
      });
      if (!res.ok) throw new Error("فشل الإرسال");
      const note = await res.json();
      setTicket({ ...ticket, notes: [...(ticket.notes || []), note] });
      setReplyText("");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !ticket) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = async () => {
        const dataUrl = reader.result as string;
        const res = await fetch(`${API_BASE}/portal/upload`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ticket_id: ticket.id,
            ticket_number: ticket.ticket_number,
            phone,
            company_slug: companySlug,
            file_name: file.name,
            file_url: dataUrl,
            file_type: file.type,
          }),
        });
        if (res.ok) {
          const att = await res.json();
          setTicket({
            ...ticket,
            notes: [...(ticket.notes || []), {
              id: `att-${att.id}`,
              author_name: phone,
              content: `📎 ${isAr ? "مرفق" : "Attachment"}: ${file.name}`,
              created_at: att.created_at,
            }],
          });
        }
        setUploading(false);
      };
      reader.readAsDataURL(file);
    } catch {
      setUploading(false);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  const color = branding?.color || "#E85C36";

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100" dir={isAr ? "rtl" : "ltr"} style={{ fontFamily: "'Tajawal', sans-serif" }}>
      <header className="bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-3xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {branding?.logo ? (
              <img src={branding.logo} alt="" className="w-8 h-8 rounded-lg" />
            ) : (
              <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-black text-sm" style={{ backgroundColor: color }}>M</div>
            )}
            <span className="font-bold text-slate-800 text-lg">{branding?.name || "نظام الدعم"}</span>
          </div>
          <button
            onClick={() => setLang(lang === "ar" ? "en" : "ar")}
            className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 transition-colors font-bold"
          >
            <Globe className="w-4 h-4" />
            {lang === "ar" ? "EN" : "عربي"}
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-8">
        {!ticket ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-2xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="p-8 text-center" style={{ background: `linear-gradient(135deg, ${color}15, ${color}05)` }}>
              <div className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center" style={{ backgroundColor: color }}>
                <Search className="w-8 h-8 text-white" />
              </div>
              <h1 className="text-2xl font-black text-slate-800 mb-2">
                {isAr ? "متابعة التذكرة" : "Track Your Ticket"}
              </h1>
              <p className="text-sm text-slate-500">
                {isAr ? "أدخل رقم الطلب أو رقم التذكرة ورقم الجوال للمتابعة" : "Enter your order or ticket number and phone to track"}
              </p>
            </div>

            <form onSubmit={handleLookup} className="p-6 space-y-4">
              <div className="flex gap-2 mb-2">
                <button
                  type="button"
                  onClick={() => setLookupMode("order")}
                  className={`flex-1 py-2 rounded-xl text-sm font-bold transition-colors ${lookupMode === "order" ? "text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                  style={lookupMode === "order" ? { backgroundColor: color } : {}}
                >
                  {isAr ? "رقم الطلب" : "Order Number"}
                </button>
                <button
                  type="button"
                  onClick={() => setLookupMode("ticket")}
                  className={`flex-1 py-2 rounded-xl text-sm font-bold transition-colors ${lookupMode === "ticket" ? "text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
                  style={lookupMode === "ticket" ? { backgroundColor: color } : {}}
                >
                  {isAr ? "رقم التذكرة" : "Ticket Number"}
                </button>
              </div>

              {lookupMode === "order" ? (
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1.5">
                    {isAr ? "رقم الطلب" : "Order Number"}
                  </label>
                  <input
                    type="text"
                    value={orderNumber}
                    onChange={e => setOrderNumber(e.target.value)}
                    placeholder={isAr ? "مثال: ORD-12345" : "e.g. ORD-12345"}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 text-sm outline-none focus:border-primary transition-colors"
                    dir="ltr"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1.5">
                    {isAr ? "رقم التذكرة" : "Ticket Number"}
                  </label>
                  <input
                    type="text"
                    value={ticketNumber}
                    onChange={e => setTicketNumber(e.target.value)}
                    placeholder={isAr ? "مثال: 1001" : "e.g. 1001"}
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 text-sm outline-none focus:border-primary transition-colors"
                    dir="ltr"
                    required
                  />
                </div>
              )}
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1.5">
                  {isAr ? "رقم الجوال" : "Phone Number"}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder={isAr ? "مثال: 0500000001" : "e.g. 0500000001"}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-slate-800 text-sm outline-none focus:border-primary transition-colors"
                  dir="ltr"
                  required
                />
              </div>

              {error && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-red-50 border border-red-200 rounded-xl p-3 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-red-500" />
                  <span className="text-sm text-red-600 font-bold">{error}</span>
                </motion.div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl text-white font-bold text-sm shadow-lg transition-all hover:-translate-y-0.5 disabled:opacity-50"
                style={{ backgroundColor: color }}
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin mx-auto" />
                ) : (
                  isAr ? "بحث" : "Search"
                )}
              </button>
            </form>
          </motion.div>
        ) : (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
            <button
              onClick={() => { setTicket(null); setError(""); }}
              className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 font-bold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {isAr ? "رجوع" : "Back"}
            </button>

            <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <span className="text-xs text-slate-400 font-mono">#{ticket.ticket_number}</span>
                  <h2 className="text-lg font-bold text-slate-800 mt-1">{ticket.subject}</h2>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold ${statusLabels[ticket.status]?.color || ""} ${statusLabels[ticket.status]?.bg || ""}`}>
                  {isAr ? statusLabels[ticket.status]?.ar : statusLabels[ticket.status]?.en || ticket.status}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="bg-slate-50 rounded-lg p-3">
                  <span className="text-xs text-slate-400 block mb-1">{isAr ? "الاسم" : "Name"}</span>
                  <span className="font-bold text-slate-700">{ticket.customer_name}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <span className="text-xs text-slate-400 block mb-1">{isAr ? "القسم" : "Department"}</span>
                  <span className="font-bold text-slate-700">{ticket.department_name || (isAr ? "عام" : "General")}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <span className="text-xs text-slate-400 block mb-1">{isAr ? "الأولوية" : "Priority"}</span>
                  <span className="font-bold text-slate-700">{ticket.priority}</span>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <span className="text-xs text-slate-400 block mb-1">{isAr ? "تاريخ الإنشاء" : "Created"}</span>
                  <span className="font-bold text-slate-700 text-xs">{new Date(ticket.created_at).toLocaleDateString(isAr ? "ar-SA" : "en-US")}</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-6">
              <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-slate-400" />
                {isAr ? "المحادثة" : "Conversation"}
              </h3>

              <div className="space-y-3 max-h-80 overflow-y-auto mb-4">
                {(!ticket.notes || ticket.notes.length === 0) ? (
                  <p className="text-sm text-slate-400 text-center py-8">{isAr ? "لا توجد رسائل بعد" : "No messages yet"}</p>
                ) : (
                  ticket.notes.map((note: any) => {
                    const isCustomer = note.author_name === phone || note.author_name === ticket.customer_phone;
                    return (
                      <div key={note.id} className={`flex ${isCustomer ? (isAr ? "justify-start" : "justify-end") : (isAr ? "justify-end" : "justify-start")}`}>
                        <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 ${isCustomer ? "bg-slate-100 text-slate-800" : "text-white"}`} style={!isCustomer ? { backgroundColor: color } : {}}>
                          <p className="text-sm leading-relaxed">{note.content}</p>
                          <p className={`text-[10px] mt-1 ${isCustomer ? "text-slate-400" : "text-white/70"}`}>
                            {new Date(note.created_at).toLocaleString(isAr ? "ar-SA" : "en-US", { hour: "2-digit", minute: "2-digit" })}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={msgsEndRef} />
              </div>

              {ticket.status !== "closed" && ticket.status !== "resolved" ? (
                <div className="flex gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    accept="image/*,.pdf,.doc,.docx,.txt"
                    onChange={handleFileUpload}
                  />
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="px-3 py-2.5 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-700 hover:border-slate-300 transition-all"
                    title={isAr ? "إرفاق ملف" : "Attach file"}
                  >
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
                  </button>
                  <input
                    value={replyText}
                    onChange={e => setReplyText(e.target.value)}
                    placeholder={isAr ? "اكتب ردك هنا..." : "Type your reply..."}
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 text-slate-800 text-sm outline-none focus:border-primary transition-colors"
                    onKeyDown={e => e.key === "Enter" && handleReply()}
                  />
                  <button
                    onClick={handleReply}
                    disabled={!replyText.trim() || sending}
                    className="px-4 py-2.5 rounded-xl text-white font-bold text-sm disabled:opacity-50 transition-all"
                    style={{ backgroundColor: color }}
                  >
                    {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              ) : (
                <div className="bg-green-50 border border-green-200 rounded-xl p-3 text-center">
                  <CheckCircle className="w-5 h-5 text-green-500 mx-auto mb-1" />
                  <p className="text-sm text-green-600 font-bold">
                    {isAr ? "تم إغلاق هذه التذكرة" : "This ticket is closed"}
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </main>

      <footer className="text-center py-6 text-xs text-slate-400">
        {isAr ? "مدعوم من" : "Powered by"} <span className="font-bold" style={{ color }}>melen</span>
      </footer>
    </div>
  );
}
