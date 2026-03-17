import React, { useState, useRef, useEffect } from "react";
import { useListTickets, useUpdateTicketStatus, useCreateTicket, useUpdateTicket, useListDepartments, useListUsers } from "@workspace/api-client-react";
import type { Ticket, Note, User, Department, UpdateTicketRequest, CreateTicketRequest } from "@workspace/api-client-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Filter, Plus, X, Clock, Send, Ticket as TicketIcon, Sparkles, Brain, MessageSquarePlus, FileText, Smile, Frown, Meh, Copy, Check, CheckSquare, Square, Users, ExternalLink, AtSign, Edit3 } from "lucide-react";
import { formatRelativeTime, getStatusColor, getStatusLabel, getPriorityLabel, cn, getPriorityColor } from "@/lib/utils";
import { apiFetch } from "@/lib/api";
import { useLocation } from "wouter";

interface SentimentResult {
  sentiment: string;
  label_ar: string;
  score: number;
  reason: string;
}

interface SuggestedReplyResult {
  suggested_reply: string;
  notes?: string;
}

interface SummaryResult {
  summary: string;
}

export default function Tickets() {
  const [activeTab, setActiveTab] = useState<string>("");
  const [search, setSearch] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [showSanad, setShowSanad] = useState(false);
  const [sentimentData, setSentimentData] = useState<SentimentResult | null>(null);
  const [suggestedReply, setSuggestedReply] = useState<SuggestedReplyResult | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkAction, setBulkAction] = useState("");
  const [bulkAssignUser, setBulkAssignUser] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [mentionSearch, setMentionSearch] = useState("");
  const [mentionCursorPos, setMentionCursorPos] = useState(0);
  const [editingField, setEditingField] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const selected = params.get("selected");
    if (selected) {
      setSelectedTicketId(parseInt(selected));
    }
  }, []);

  const [createForm, setCreateForm] = useState<{
    subject: string;
    customer_name: string;
    customer_phone: string;
    customer_email: string;
    channel: CreateTicketRequest["channel"];
    department_id: number | undefined;
    priority: CreateTicketRequest["priority"];
    description: string;
  }>({
    subject: "",
    customer_name: "",
    customer_phone: "",
    customer_email: "",
    channel: "whatsapp",
    department_id: undefined,
    priority: "normal",
    description: "",
  });

  const sentimentMutation = useMutation({
    mutationFn: (data: { text: string; ticket_id: number }) => apiFetch<SentimentResult>("/ai/sentiment", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (data) => setSentimentData(data),
  });

  const suggestReplyMutation = useMutation({
    mutationFn: (data: { ticket_id: number }) => apiFetch<SuggestedReplyResult>("/ai/suggest-reply", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (data) => setSuggestedReply(data),
  });

  const summarizeMutation = useMutation({
    mutationFn: (data: { ticket_id: number }) => apiFetch<SummaryResult>("/ai/summarize", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (data) => setSummary(data.summary),
  });

  const { data, isLoading, refetch } = useListTickets({ 
    status: activeTab || undefined,
    search: search || undefined
  });

  const updateStatusMutation = useUpdateTicketStatus();
  const createTicketMutation = useCreateTicket();
  const updateTicketMutation = useUpdateTicket();

  const { data: departmentsData } = useListDepartments();
  const { data: usersData } = useListUsers();

  const departments: Department[] = Array.isArray(departmentsData) ? departmentsData : (departmentsData as { departments?: Department[] })?.departments || [];
  const usersList: User[] = Array.isArray(usersData) ? usersData : (usersData as { users?: User[] })?.users || [];

  const selectedTicket = data?.tickets?.find((t: Ticket) => t.id === selectedTicketId);

  const { data: ticketNotes, refetch: refetchNotes } = useQuery({
    queryKey: ["ticket-notes", selectedTicketId],
    queryFn: () => apiFetch<Note[]>(`/tickets/${selectedTicketId}/notes`),
    enabled: !!selectedTicketId,
  });

  const { data: mentionUsers } = useQuery({
    queryKey: ["users-mention"],
    queryFn: () => apiFetch<User[] | { users: User[] }>("/users"),
    enabled: showMentionDropdown,
  });

  const addNoteMutation = useMutation({
    mutationFn: (data: { content: string; type: string }) =>
      apiFetch<Note>(`/tickets/${selectedTicketId}/notes`, { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      setNoteText("");
      refetchNotes();
    },
    onError: () => {
      setActionError("فشل إضافة الملاحظة");
    },
  });

  const tabs = [
    { id: "", label: "الكل" },
    { id: "open", label: "مفتوحة" },
    { id: "progress", label: "قيد المعالجة" },
    { id: "waiting", label: "بانتظار العميل" },
    { id: "closed", label: "مغلقة" },
  ];

  const handleStatusChange = async (status: string) => {
    if (!selectedTicketId) return;
    try {
      setActionError(null);
      await updateStatusMutation.mutateAsync({
        id: selectedTicketId,
        data: { status: status as UpdateTicketRequest["status"] }
      });
      refetch();
    } catch {
      setActionError("فشل تحديث حالة التذكرة");
    }
  };

  const handleCreateTicket = async () => {
    if (!createForm.subject || !createForm.customer_name) return;
    try {
      setActionError(null);
      await createTicketMutation.mutateAsync({
        data: {
          subject: createForm.subject,
          customer_name: createForm.customer_name,
          customer_phone: createForm.customer_phone || undefined,
          customer_email: createForm.customer_email || undefined,
          channel: createForm.channel,
          department_id: createForm.department_id,
          priority: createForm.priority,
          description: createForm.description || undefined,
        }
      });
      setShowCreateModal(false);
      setCreateForm({
        subject: "", customer_name: "", customer_phone: "", customer_email: "",
        channel: "whatsapp", department_id: undefined, priority: "normal", description: "",
      });
      refetch();
    } catch {
      setActionError("فشل إنشاء التذكرة");
    }
  };

  const handleUpdateField = async (field: keyof UpdateTicketRequest, value: UpdateTicketRequest[keyof UpdateTicketRequest]) => {
    if (!selectedTicketId) return;
    try {
      setActionError(null);
      await updateTicketMutation.mutateAsync({
        id: selectedTicketId,
        data: { [field]: value } as UpdateTicketRequest,
      });
      refetch();
      setEditingField(null);
    } catch {
      setActionError("فشل تحديث الحقل");
    }
  };

  const toggleSelectTicket = (id: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (!data?.tickets) return;
    if (selectedIds.size === data.tickets.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(data.tickets.map((t: Ticket) => t.id)));
    }
  };

  const handleBulkAction = async () => {
    if (selectedIds.size === 0 || !bulkAction) return;
    try {
      setActionError(null);
      const ids = Array.from(selectedIds);
      for (const id of ids) {
        if (bulkAction === "close") {
          await updateStatusMutation.mutateAsync({ id, data: { status: "closed" } });
        } else if (bulkAction === "open" || bulkAction === "progress" || bulkAction === "waiting") {
          await updateStatusMutation.mutateAsync({ id, data: { status: bulkAction as UpdateTicketRequest["status"] } });
        } else if (bulkAction === "assign" && bulkAssignUser) {
          await updateTicketMutation.mutateAsync({ id, data: { assigned_to: bulkAssignUser } });
        }
      }
      setSelectedIds(new Set());
      setBulkAction("");
      setBulkAssignUser(null);
      refetch();
    } catch {
      setActionError("فشل تنفيذ الإجراء الجماعي");
    }
  };

  const handleNoteTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    const cursorPos = e.target.selectionStart;
    setNoteText(val);
    setMentionCursorPos(cursorPos);

    const textBeforeCursor = val.slice(0, cursorPos);
    const atMatch = textBeforeCursor.match(/@([^\s]*)$/);
    if (atMatch) {
      setMentionSearch(atMatch[1]);
      setShowMentionDropdown(true);
    } else {
      setShowMentionDropdown(false);
    }
  };

  const insertMention = (name: string) => {
    const textBeforeCursor = noteText.slice(0, mentionCursorPos);
    const textAfterCursor = noteText.slice(mentionCursorPos);
    const atIndex = textBeforeCursor.lastIndexOf("@");
    const newText = textBeforeCursor.slice(0, atIndex) + `@${name} ` + textAfterCursor;
    setNoteText(newText);
    setShowMentionDropdown(false);
    noteTextareaRef.current?.focus();
  };

  const handleSendNote = () => {
    if (!noteText.trim() || !selectedTicketId) return;
    addNoteMutation.mutate({ content: noteText, type: "internal" });
  };

  const navigateToInbox = (phone?: string | null) => {
    if (phone) {
      navigate(`/inbox?phone=${encodeURIComponent(phone)}`);
    } else {
      navigate("/inbox");
    }
  };

  const allMentionUsers: User[] = Array.isArray(mentionUsers) ? mentionUsers : (mentionUsers as { users?: User[] })?.users || [];
  const filteredMentionUsers = allMentionUsers.filter((u: User) =>
    !mentionSearch || u.full_name?.includes(mentionSearch)
  );

  const notesList: Note[] = Array.isArray(ticketNotes) ? ticketNotes : [];

  return (
    <div className="h-full flex flex-col relative -mx-4 md:-mx-6 lg:-mx-8 -my-4 md:-my-6 lg:-my-8">
      <AnimatePresence>
        {actionError && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="absolute top-2 left-1/2 -translate-x-1/2 z-50 bg-red-500 text-white px-4 py-2 rounded-lg shadow-lg text-sm font-medium flex items-center gap-2"
          >
            {actionError}
            <button onClick={() => setActionError(null)} className="hover:bg-red-600 rounded p-0.5"><X className="w-4 h-4" /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="px-4 md:px-6 lg:px-8 pt-4 md:pt-6 lg:pt-8 shrink-0 bg-background">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white">التذاكر</h2>
            <p className="text-slate-500 text-sm mt-1 font-medium">إدارة ومتابعة طلبات العملاء</p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/25 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-5 h-5" />
            تذكرة جديدة
          </button>
        </div>

        <AnimatePresence>
          {selectedIds.size > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="bg-primary/5 dark:bg-primary/10 border border-primary/20 rounded-2xl p-3 flex items-center gap-3 mb-4 flex-wrap"
            >
              <span className="text-sm font-bold text-primary">{selectedIds.size} تذكرة محددة</span>
              <select
                value={bulkAction}
                onChange={e => setBulkAction(e.target.value)}
                className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
              >
                <option value="">اختر إجراء...</option>
                <option value="open">تغيير → مفتوحة</option>
                <option value="progress">تغيير → قيد المعالجة</option>
                <option value="waiting">تغيير → بانتظار العميل</option>
                <option value="close">إغلاق</option>
                <option value="assign">تعيين موظف</option>
              </select>
              {bulkAction === "assign" && (
                <select
                  value={bulkAssignUser || ""}
                  onChange={e => setBulkAssignUser(parseInt(e.target.value) || null)}
                  className="text-sm px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white"
                >
                  <option value="">اختر موظف...</option>
                  {usersList.map((u: User) => (
                    <option key={u.id} value={u.id}>{u.full_name}</option>
                  ))}
                </select>
              )}
              <button
                onClick={handleBulkAction}
                disabled={!bulkAction || (bulkAction === "assign" && !bulkAssignUser)}
                className="bg-primary text-white px-4 py-1.5 rounded-lg text-sm font-bold disabled:opacity-50 hover:bg-primary/90 transition-colors"
              >
                تنفيذ
              </button>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="text-sm text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-medium"
              >
                إلغاء التحديد
              </button>
            </motion.div>
          )}
        </AnimatePresence>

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
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 ps-9 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all rounded-tl-[10px] rounded-tr-[10px] rounded-br-[10px] rounded-bl-[10px]"
              />
            </div>
            <button className="p-2.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 transition-colors">
              <Filter className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
      <div className="flex-1 flex overflow-hidden px-4 md:px-6 lg:px-8 pb-4 md:pb-6 lg:pb-8">
        
        <div className={cn("flex-1 bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden flex flex-col min-h-0 transition-all", selectedTicketId && "hidden xl:flex xl:w-1/2 xl:flex-none")}>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-start">
              <thead className="bg-slate-50/80 dark:bg-slate-800/80 border-b border-slate-100 dark:border-slate-700 text-slate-500 text-xs font-bold uppercase sticky top-0 z-10 backdrop-blur-md">
                <tr>
                  <th className="px-3 py-4 text-center w-10">
                    <button onClick={toggleSelectAll} className="text-slate-400 hover:text-primary transition-colors">
                      {data?.tickets?.length && selectedIds.size === data.tickets.length ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    </button>
                  </th>
                  <th className="px-4 py-4 text-start font-bold">الرقم</th>
                  <th className="px-4 py-4 text-start font-bold">العميل</th>
                  <th className="px-4 py-4 text-start font-bold">القسم / الموظف</th>
                  <th className="px-4 py-4 text-start font-bold">الحالة</th>
                  <th className="px-4 py-4 text-start font-bold">تحديث</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                {isLoading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12">
                      <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin mx-auto"></div>
                    </td>
                  </tr>
                ) : data?.tickets?.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-slate-500 font-medium">لا توجد تذاكر متطابقة</td>
                  </tr>
                ) : data?.tickets?.map((ticket: Ticket, i: number) => (
                  <motion.tr 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    key={ticket.id} 
                    onClick={() => setSelectedTicketId(ticket.id)}
                    className={cn(
                      "hover:bg-slate-50/50 dark:hover:bg-slate-700/20 cursor-pointer transition-colors group",
                      selectedTicketId === ticket.id && "bg-primary/5 dark:bg-primary/10",
                      selectedIds.has(ticket.id) && "bg-primary/5"
                    )}
                  >
                    <td className="px-3 py-4 text-center">
                      <button onClick={(e) => toggleSelectTicket(ticket.id, e)} className="text-slate-400 hover:text-primary transition-colors">
                        {selectedIds.has(ticket.id) ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
                      </button>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm font-bold font-mono text-slate-900 dark:text-white">#{ticket.ticket_number || ticket.id}</span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-bold text-sm text-slate-800 dark:text-white mb-0.5 group-hover:text-primary transition-colors">{ticket.subject}</div>
                      <div className="text-xs text-slate-500 font-medium flex gap-2">
                        <span>{ticket.customer_name}</span>
                        <span>•</span>
                        <span className={cn("px-1.5 py-0.5 rounded text-[10px]", getPriorityColor(ticket.priority))}>{getPriorityLabel(ticket.priority)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-slate-800 dark:text-white font-medium">{ticket.department_name || '—'}</div>
                      <div className="text-xs text-slate-500">{ticket.assigned_to_name || 'غير معين'}</div>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-md border ${getStatusColor(ticket.status)}`}>
                        {getStatusLabel(ticket.status)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-slate-600 dark:text-slate-300">{formatRelativeTime(ticket.updated_at || ticket.created_at)}</div>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <AnimatePresence>
          {selectedTicket && (
            <>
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
                className="fixed xl:static inset-y-0 start-0 w-full md:w-[500px] lg:w-[600px] xl:w-1/2 bg-white dark:bg-slate-900 shadow-2xl xl:shadow-sm z-50 flex flex-col border-e xl:border-s xl:border-e-0 border-slate-200 dark:border-slate-800 xl:ms-6 xl:rounded-2xl"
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
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigateToInbox(selectedTicket.customer_phone)}
                      className="px-3 py-2 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors border border-emerald-200 dark:border-emerald-500/30"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      محادثة العميل
                    </button>
                    <button onClick={() => setSelectedTicketId(null)} className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 transition-colors shrink-0">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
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
                      <div className="flex gap-2 flex-wrap">
                        <span className="text-xs bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-1 rounded-lg font-medium shadow-sm">قناة: {selectedTicket.channel}</span>
                        <span className="text-xs bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-1 rounded-lg font-medium shadow-sm">قسم: {selectedTicket.department_name || '-'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                      تعديل الحقول
                      <Edit3 className="w-3 h-3" />
                    </h4>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs text-slate-500 mb-1 block">الموضوع</label>
                        {editingField === "subject" ? (
                          <div className="flex gap-1">
                            <input
                              defaultValue={selectedTicket.subject}
                              onBlur={(e) => handleUpdateField("subject", e.target.value)}
                              onKeyDown={(e) => { if (e.key === "Enter") handleUpdateField("subject", (e.target as HTMLInputElement).value); }}
                              autoFocus
                              className="flex-1 text-sm px-2 py-1 rounded border border-primary/30 bg-white dark:bg-slate-700 text-slate-800 dark:text-white outline-none"
                            />
                          </div>
                        ) : (
                          <div
                            onClick={() => setEditingField("subject")}
                            className="text-sm text-slate-800 dark:text-white bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 px-2 py-1 rounded cursor-pointer hover:border-primary/50 transition-colors truncate"
                          >
                            {selectedTicket.subject}
                          </div>
                        )}
                      </div>
                      <div>
                        <label className="text-xs text-slate-500 mb-1 block">الأولوية</label>
                        <select
                          value={selectedTicket.priority}
                          onChange={(e) => handleUpdateField("priority", e.target.value as UpdateTicketRequest["priority"])}
                          className="w-full text-sm px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white outline-none cursor-pointer"
                        >
                          <option value="low">منخفضة</option>
                          <option value="normal">عادية</option>
                          <option value="high">عالية</option>
                          <option value="urgent">عاجلة</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-slate-500 mb-1 block">القسم</label>
                        <select
                          value={selectedTicket.department_id || ""}
                          onChange={(e) => handleUpdateField("department_id", parseInt(e.target.value) || null)}
                          className="w-full text-sm px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white outline-none cursor-pointer"
                        >
                          <option value="">بدون قسم</option>
                          {departments.map((d: Department) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs text-slate-500 mb-1 block">الموظف المسؤول</label>
                        <select
                          value={selectedTicket.assigned_to || ""}
                          onChange={(e) => handleUpdateField("assigned_to", parseInt(e.target.value) || null)}
                          className="w-full text-sm px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white outline-none cursor-pointer"
                        >
                          <option value="">غير معين</option>
                          {usersList.map((u: User) => (
                            <option key={u.id} value={u.id}>{u.full_name}</option>
                          ))}
                        </select>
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
                    {notesList.length === 0 ? (
                      <div className="text-center py-8 text-sm text-slate-500 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                        لا توجد ملاحظات بعد
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-64 overflow-y-auto">
                        {notesList.slice().reverse().map((note: Note) => (
                          <div key={note.id} className={cn(
                            "p-3 rounded-xl border text-sm",
                            note.type === "internal"
                              ? "bg-amber-50/50 dark:bg-amber-500/5 border-amber-100 dark:border-amber-500/20"
                              : "bg-slate-50 dark:bg-slate-800/50 border-slate-100 dark:border-slate-700"
                          )}>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{note.author_name}</span>
                              <span className="text-[10px] text-slate-400">{formatRelativeTime(note.created_at)}</span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">{note.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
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
                      <span className="text-xs font-bold px-2 py-1 rounded bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400">ملاحظة داخلية</span>
                      <span className="text-[10px] text-slate-400 flex items-center gap-1">
                        <AtSign className="w-3 h-3" />
                        اكتب @ لذكر موظف
                      </span>
                    </div>
                    <div className="relative">
                      <textarea 
                        ref={noteTextareaRef}
                        rows={3}
                        value={noteText}
                        onChange={handleNoteTextChange}
                        placeholder="اكتب ملاحظة داخلية... (استخدم @ لذكر موظف)"
                        className="w-full bg-transparent border-none p-3 text-sm focus:outline-none resize-none outline-none dark:text-white"
                      ></textarea>
                      <AnimatePresence>
                        {showMentionDropdown && filteredMentionUsers.length > 0 && (
                          <motion.div
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 5 }}
                            className="absolute bottom-full mb-1 start-3 w-56 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 max-h-40 overflow-y-auto"
                          >
                            {filteredMentionUsers.slice(0, 8).map((u: User) => (
                              <button
                                key={u.id}
                                onClick={() => insertMention(u.full_name)}
                                className="w-full text-start px-3 py-2 text-sm hover:bg-primary/5 dark:hover:bg-primary/10 flex items-center gap-2 transition-colors"
                              >
                                <Users className="w-3.5 h-3.5 text-slate-400" />
                                <span className="font-medium text-slate-700 dark:text-slate-300">{u.full_name}</span>
                              </button>
                            ))}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <div className="flex justify-between items-center px-3 py-2 bg-slate-100/50 dark:bg-slate-900/50 border-t border-slate-100 dark:border-slate-700/50">
                      <div className="flex gap-1">
                         <button className="p-1.5 text-slate-400 hover:text-primary transition-colors rounded"><Clock className="w-4 h-4" /></button>
                      </div>
                      <button
                        onClick={handleSendNote}
                        disabled={!noteText.trim() || addNoteMutation.isPending}
                        className="bg-primary hover:bg-primary/90 text-white rounded-lg px-4 py-1.5 text-sm font-bold flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <span>{addNoteMutation.isPending ? "جاري..." : "إرسال"}</span>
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
      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-6 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">إنشاء تذكرة جديدة</h2>
                <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4 overflow-y-auto flex-1">
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">الموضوع *</label>
                  <input
                    value={createForm.subject}
                    onChange={e => setCreateForm(prev => ({ ...prev, subject: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                    placeholder="موضوع التذكرة"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">اسم العميل *</label>
                    <input
                      value={createForm.customer_name}
                      onChange={e => setCreateForm(prev => ({ ...prev, customer_name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                      placeholder="اسم العميل"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">رقم الجوال</label>
                    <input
                      value={createForm.customer_phone}
                      onChange={e => setCreateForm(prev => ({ ...prev, customer_phone: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                      placeholder="05xxxxxxxx"
                      dir="ltr"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">البريد الإلكتروني</label>
                    <input
                      value={createForm.customer_email}
                      onChange={e => setCreateForm(prev => ({ ...prev, customer_email: e.target.value }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                      placeholder="email@example.com"
                      dir="ltr"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">القناة</label>
                    <select
                      value={createForm.channel}
                      onChange={e => setCreateForm(prev => ({ ...prev, channel: e.target.value as CreateTicketRequest["channel"] }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                    >
                      <option value="whatsapp">واتساب</option>
                      <option value="email">بريد إلكتروني</option>
                      <option value="phone">هاتف</option>
                      <option value="social">وسائل التواصل</option>
                      <option value="chat">محادثة</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">القسم</label>
                    <select
                      value={createForm.department_id || ""}
                      onChange={e => setCreateForm(prev => ({ ...prev, department_id: parseInt(e.target.value) || undefined }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                    >
                      <option value="">بدون قسم</option>
                      {departments.map((d: Department) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">الأولوية</label>
                    <select
                      value={createForm.priority}
                      onChange={e => setCreateForm(prev => ({ ...prev, priority: e.target.value as CreateTicketRequest["priority"] }))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm"
                    >
                      <option value="low">منخفضة</option>
                      <option value="normal">عادية</option>
                      <option value="high">عالية</option>
                      <option value="urgent">عاجلة</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5">الوصف</label>
                  <textarea
                    value={createForm.description}
                    onChange={e => setCreateForm(prev => ({ ...prev, description: e.target.value }))}
                    rows={3}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white text-sm resize-none"
                    placeholder="وصف المشكلة..."
                  />
                </div>
              </div>
              <div className="p-6 border-t border-slate-200 dark:border-slate-700 flex gap-2 justify-end">
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 transition-all"
                >
                  إلغاء
                </button>
                <button
                  onClick={handleCreateTicket}
                  disabled={createTicketMutation.isPending || !createForm.subject || !createForm.customer_name}
                  className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-gradient-to-r from-primary to-[#FF7A52] shadow-lg hover:shadow-primary/40 transition-all disabled:opacity-50"
                >
                  {createTicketMutation.isPending ? "جاري الإنشاء..." : "إنشاء التذكرة"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
