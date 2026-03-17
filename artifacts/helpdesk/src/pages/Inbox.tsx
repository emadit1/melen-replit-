import React, { useState, useEffect } from "react";
import { useListWaMessages } from "@workspace/api-client-react";
import { Search, Send, Paperclip, CheckCircle2, UserCircle, MoreVertical, MessageCircle, Clock, Check, CheckCheck, Smile, Plus, Lock, ArrowRight, Ticket as TicketIcon, UserCog, Briefcase } from "lucide-react";
import { formatRelativeTime, cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import { useLocation } from "wouter";

export default function Inbox() {
  const { data: conversations, isLoading } = useListWaMessages();
  const [selectedConv, setSelectedConv] = useState<string | null>(null);
  const [msgText, setMsgText] = useState("");
  const [pendingPhone, setPendingPhone] = useState<string | null>(null);
  const [location] = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const phone = params.get("phone");
    if (phone) {
      setPendingPhone(phone);
    }
  }, [location]);

  useEffect(() => {
    if (pendingPhone && conversations && conversations.length > 0) {
      const match = conversations.find(c => c.phone === pendingPhone || c.phone?.includes(pendingPhone));
      if (match) {
        setSelectedConv(match.phone);
      }
      setPendingPhone(null);
    }
  }, [pendingPhone, conversations]);

  const selectedData = conversations?.find(c => c.phone === selectedConv);

  return (
    <div className="flex h-[calc(100vh-140px)] bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden -m-2 md:m-0">
      
      {/* Panel 1: Conversation List */}
      <div className={cn("w-full md:w-80 lg:w-96 flex-col border-e border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-[#0B1120] shrink-0", selectedConv ? "hidden md:flex" : "flex")}>
        <div className="p-4 md:p-6 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-black text-slate-800 dark:text-white">صندوق الوارد</h2>
            <div className="bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400 px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-500/30">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              متصل
            </div>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-slate-400" />
            <input 
              type="text" 
              placeholder="بحث في المحادثات..." 
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 ps-10 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none shadow-sm transition-all text-slate-700 dark:text-slate-200"
            />
          </div>
        </div>
        
        <div className="flex-1 overflow-y-auto p-3 space-y-1 scroll-smooth">
          {isLoading ? (
            <div className="p-8 flex justify-center"><div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div></div>
          ) : conversations?.map((conv, i) => (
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
                {conv.unread_count > 0 && (
                  <span className="absolute -top-1 -end-1 w-5 h-5 bg-primary text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900 shadow-md">
                    {conv.unread_count}
                  </span>
                )}
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex justify-between items-center mb-1">
                  <h4 className={cn("text-sm truncate", conv.unread_count > 0 ? "font-bold text-slate-900 dark:text-white" : "font-semibold text-slate-700 dark:text-slate-300")}>
                    {conv.name || conv.phone}
                  </h4>
                  <span className={cn("text-[10px] whitespace-nowrap font-medium", conv.unread_count > 0 ? "text-primary font-bold" : "text-slate-500")}>
                    {formatRelativeTime(conv.last_message_time)}
                  </span>
                </div>
                <p className={cn("text-xs truncate max-w-[90%]", conv.unread_count > 0 ? "font-bold text-slate-800 dark:text-slate-200" : "text-slate-500")}>
                  {conv.last_message}
                </p>
              </div>
            </motion.div>
          ))}
          {(!conversations || conversations.length === 0) && !isLoading && (
            <div className="text-center py-12 text-slate-500">
              <MessageCircle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="font-bold">لا توجد محادثات</p>
            </div>
          )}
        </div>
      </div>

      {/* Panel 2: Chat Area */}
      <div className={cn("flex-1 flex flex-col bg-[url('https://i.ibb.co/3s1f9bT/wa-bg.png')] dark:bg-[url('https://i.ibb.co/6w4g7k4/wa-bg-dark.png')] bg-repeat bg-[length:400px_400px] relative before:absolute before:inset-0 before:bg-white/80 dark:before:bg-slate-950/80 before:z-0", !selectedConv ? "hidden md:flex" : "flex")}>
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
              <div className="flex items-center gap-1 md:gap-2">
                <button className="px-3 py-1.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 text-xs font-bold rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-500/30">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">إغلاق</span>
                </button>
                <button className="p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors xl:hidden">
                  <MoreVertical className="w-5 h-5" />
                </button>
              </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 md:space-y-6 relative z-10 scroll-smooth">
              <div className="flex justify-center mb-6">
                <span className="text-xs font-bold bg-white/80 dark:bg-slate-800/80 text-slate-500 px-3 py-1 rounded-lg backdrop-blur-md shadow-sm border border-slate-100 dark:border-slate-700">اليوم</span>
              </div>
              
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2 w-full max-w-[85%] md:max-w-[70%]">
                <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl rounded-tr-sm shadow-sm border border-slate-100 dark:border-slate-700 relative group">
                  <p className="text-[13px] text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">السلام عليكم، هل يمكنني الاستفسار عن طلبي رقم #1042؟ لقد تأخر عن الموعد المحدد للتوصيل وأريد معرفة حالة الشحنة.</p>
                  <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-400">
                    <span>10:42 ص</span>
                  </div>
                </div>
              </motion.div>

              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="flex gap-2 w-full max-w-[85%] md:max-w-[70%] ms-auto flex-row-reverse">
                <div className="bg-[#E85C36] text-white p-3 rounded-2xl rounded-tl-sm shadow-md relative">
                  <p className="text-[13px] leading-relaxed whitespace-pre-wrap">وعليكم السلام ورحمة الله وبركاته، أهلاً بك أستاذي الكريم.
نعتذر جداً عن هذا التأخير. لحظات وأتحقق لك من حالة الطلب مع شركة الشحن.</p>
                  <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-white/70">
                    <span>10:45 ص</span>
                    <CheckCheck className="w-3 h-3 text-blue-200" />
                  </div>
                </div>
              </motion.div>

              <div className="flex justify-center w-full my-6">
                <div className="bg-amber-50/90 dark:bg-amber-500/10 backdrop-blur-sm border border-amber-200 dark:border-amber-500/20 rounded-xl p-3 max-w-[80%] flex gap-3 shadow-sm">
                  <div className="w-1 h-auto bg-amber-500 rounded-full shrink-0"></div>
                  <div>
                    <p className="text-xs font-bold text-amber-700 dark:text-amber-500 mb-1 flex items-center gap-1"><Lock className="w-3 h-3"/> ملاحظة داخلية - أحمد</p>
                    <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">يبدو أن الطلب معلق في مستودع الرياض بسبب نقص في بيانات العنوان، سأتواصل مع المندوب الآن وتحديث العميل.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3 md:p-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 relative z-10 shrink-0">
              <div className="flex items-end gap-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-2 focus-within:ring-2 focus-within:ring-primary/20 transition-all shadow-inner">
                <div className="flex mb-1 md:hidden">
                  <button className="p-2 text-slate-400 hover:text-primary transition-colors">
                    <Plus className="w-5 h-5" />
                  </button>
                </div>
                <div className="hidden md:flex mb-1">
                  <button className="p-2 text-slate-400 hover:text-primary transition-colors">
                    <Smile className="w-5 h-5" />
                  </button>
                  <button className="p-2 text-slate-400 hover:text-primary transition-colors">
                    <Paperclip className="w-5 h-5" />
                  </button>
                </div>
                <textarea 
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="اكتب رسالتك هنا..."
                  className="flex-1 bg-transparent border-none outline-none resize-none max-h-32 min-h-[40px] py-2.5 px-2 text-[13px] md:text-sm text-slate-700 dark:text-slate-200"
                  rows={1}
                />
                <button 
                  disabled={!msgText.trim()}
                  className="w-10 h-10 md:w-11 md:h-11 rounded-xl bg-primary text-white flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed hover:bg-primary/90 transition-all mb-0.5 shadow-md shadow-primary/20 shrink-0 active:scale-95"
                >
                  <Send className="w-4 h-4 md:w-5 md:h-5 rtl:-scale-x-100" />
                </button>
              </div>
              <div className="flex justify-center mt-2">
                 <p className="text-[10px] text-slate-400 font-medium">للرد بملاحظة داخلية ابدأ الرسالة بـ /</p>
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

      {/* Panel 3: Info */}
      <div className="w-72 hidden xl:flex flex-col border-s border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
        {selectedConv ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-8">
            <div className="text-center pt-4">
              <div className="w-24 h-24 rounded-full bg-slate-100 dark:bg-slate-800 mx-auto mb-4 flex items-center justify-center border-4 border-slate-50 dark:border-slate-800/50 shadow-sm relative">
                <UserCircle className="w-12 h-12 text-slate-400" />
                <div className="absolute bottom-0 end-0 bg-white dark:bg-slate-900 rounded-full p-1 border border-slate-200 dark:border-slate-700 shadow-sm">
                   <img src="https://upload.wikimedia.org/wikipedia/commons/thumb/6/6b/WhatsApp.svg/1200px-WhatsApp.svg.png" className="w-4 h-4" alt="whatsapp" />
                </div>
              </div>
              <h3 className="font-bold text-lg text-slate-900 dark:text-white mb-1">{selectedData?.name || "عميل غير مسجل"}</h3>
              <p className="text-sm font-mono text-slate-500 bg-slate-50 dark:bg-slate-800 py-1.5 px-3 rounded-lg inline-block border border-slate-100 dark:border-slate-700" dir="ltr">{selectedConv}</p>
            </div>

            <div className="space-y-4">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <div className="w-1 h-3 bg-primary rounded-full"></div>
                إجراءات سريعة
              </h4>
              <div className="space-y-2">
                <button className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all flex items-center justify-between shadow-sm group">
                  تحويل لتذكرة دعم
                  <TicketIcon className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors" />
                </button>
                <button className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-all flex items-center justify-between shadow-sm group">
                  تعيين لموظف آخر
                  <UserCog className="w-4 h-4 text-slate-400 group-hover:text-primary transition-colors" />
                </button>
              </div>
            </div>

            <div className="space-y-4">
               <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                <div className="w-1 h-3 bg-blue-500 rounded-full"></div>
                معلومات إضافية
              </h4>
              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 border border-slate-100 dark:border-slate-700 text-sm space-y-3">
                 <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-700/50">
                    <span className="text-slate-500">حالة العميل</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">جديد</span>
                 </div>
                 <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-700/50">
                    <span className="text-slate-500">تذاكر سابقة</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">0</span>
                 </div>
                 <div className="flex justify-between items-center">
                    <span className="text-slate-500">تاريخ الإضافة</span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">اليوم</span>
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
