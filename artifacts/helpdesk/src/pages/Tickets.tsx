import React, { useState, useRef, useEffect } from "react";
import { useListTickets, useUpdateTicketStatus, useCreateTicket, useUpdateTicket, useListDepartments, useListUsers } from "@workspace/api-client-react";
import type {
  Ticket,
  Note,
  User,
  Department,
  UpdateTicketRequest,
  CreateTicketRequest,
  UpdateTicketStatusBodyStatus,
} from "@workspace/api-client-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Filter, Plus, X, Clock, Send, Ticket as TicketIcon, Sparkles, Brain, MessageSquarePlus, FileText, Smile, Frown, Meh, Copy, Check, CheckSquare, Square, Users, ExternalLink, AtSign, Edit3, UserPlus, Building2, Paperclip, AlertTriangle, Timer } from "lucide-react";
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
  const [noteType, setNoteType] = useState<"internal" | "public">("internal");
  const [showFilters, setShowFilters] = useState(false);
  const [filterPriority, setFilterPriority] = useState<string>("");
  const [filterDepartment, setFilterDepartment] = useState<number | undefined>(undefined);
  const [filterAssignedTo, setFilterAssignedTo] = useState<number | undefined>(undefined);
  const noteTextareaRef = useRef<HTMLTextAreaElement>(null);
  const queryClient = useQueryClient();
  const [, navigate] = useLocation();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const selected = params.get("selected");
    if (selected) {
      setSelectedTicketId(parseInt(selected));
    }
    const searchParam = params.get("search");
    if (searchParam) {
      setSearch(searchParam);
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
    search: search || undefined,
    priority: filterPriority || undefined,
    department_id: filterDepartment,
    assigned_to: filterAssignedTo,
  });

  const updateStatusMutation = useUpdateTicketStatus();
  const createTicketMutation = useCreateTicket();
  const updateTicketMutation = useUpdateTicket();

  const { data: departmentsData } = useListDepartments();
  const { data: usersData } = useListUsers();

  const departments: Department[] = Array.isArray(departmentsData)
    ? departmentsData
    : (departmentsData as unknown as { departments?: Department[] })?.departments || [];
  const usersList: User[] = Array.isArray(usersData)
    ? usersData
    : (usersData as unknown as { users?: User[] })?.users || [];

  const ticketFromList = data?.tickets?.find((t: Ticket) => t.id === selectedTicketId) ?? null;

  const {
    data: ticketDetail,
    isLoading: ticketDetailLoading,
    error: ticketDetailError,
  } = useQuery({
    queryKey: ["ticket-detail", selectedTicketId],
    queryFn: () => apiFetch<Ticket>(`/tickets/${selectedTicketId}`),
    enabled: !!selectedTicketId,
  });

  /** تفاصيل كاملة من الـ API حتى لو اختفت التذكرة من قائمة الوكيل بعد إسنادها لزميل */
  const selectedTicket = ticketDetail ?? ticketFromList;

  const { data: ticketNotes, refetch: refetchNotes } = useQuery({
    queryKey: ["ticket-notes", selectedTicketId],
    queryFn: () => apiFetch<Note[]>(`/tickets/${selectedTicketId}/notes`),
    enabled: !!selectedTicketId,
  });

  const { data: ticketAttachments } = useQuery<{ id: number; file_name: string; file_url: string; file_type: string | null; uploaded_by_name: string | null; created_at: string }[]>({
    queryKey: ["ticket-attachments", selectedTicketId],
    queryFn: () => apiFetch(`/tickets/${selectedTicketId}/attachments`),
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
        data: { status: status as UpdateTicketStatusBodyStatus },
      });
      await queryClient.invalidateQueries({ queryKey: ["ticket-detail", selectedTicketId] });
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
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "فشل إنشاء التذكرة");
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
      await queryClient.invalidateQueries({ queryKey: ["ticket-detail", selectedTicketId] });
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
          await updateStatusMutation.mutateAsync({
            id,
            data: { status: bulkAction as UpdateTicketStatusBodyStatus },
          });
        } else if (bulkAction === "assign" && bulkAssignUser) {
          await updateTicketMutation.mutateAsync({ id, data: { assigned_to: bulkAssignUser } });
          await queryClient.invalidateQueries({ queryKey: ["ticket-detail", id] });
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
    addNoteMutation.mutate({ content: noteText, type: noteType });
  };

  const navigateToInbox = (phone?: string | null, ticketChannel?: string | null) => {
    if (phone) {
      const ch = ticketChannel === "telegram" ? "telegram" : "whatsapp";
      navigate(`/inbox?phone=${encodeURIComponent(phone)}&channel=${encodeURIComponent(ch)}`);
    } else {
      navigate("/inbox");
    }
  };

  const allMentionUsers: User[] = Array.isArray(mentionUsers) ? mentionUsers : (mentionUsers as { users?: User[] })?.users || [];
  const filteredMentionUsers = allMentionUsers.filter((u: User) =>
    !mentionSearch || u.full_name?.includes(mentionSearch)
  );

  const notesList: Note[] = Array.isArray(ticketNotes) ? ticketNotes : [];
  const attachmentsList = Array.isArray(ticketAttachments) ? ticketAttachments : [];

  const slaInfo = (() => {
    if (!selectedTicket?.sla_deadline) return null;
    const deadline = new Date(selectedTicket.sla_deadline);
    const now = new Date();
    const diffMs = deadline.getTime() - now.getTime();
    const diffHrs = Math.floor(Math.abs(diffMs) / 3600000);
    const diffMins = Math.floor((Math.abs(diffMs) % 3600000) / 60000);
    const isOverdue = diffMs < 0;
    const isWarning = !isOverdue && diffMs < 4 * 3600000;
    return { deadline, diffHrs, diffMins, isOverdue, isWarning };
  })();

  return (
    <div className="h-full min-h-0 flex flex-col flex-1 relative -mx-4 md:-mx-6 lg:-mx-8 -my-4 md:-my-6 lg:-my-8">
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
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 ps-9 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all"
              />
            </div>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={cn(
                "p-2.5 border rounded-xl transition-colors relative",
                showFilters || filterPriority || filterDepartment || filterAssignedTo
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
              )}
            >
              <Filter className="w-4 h-4" />
              {(filterPriority || filterDepartment || filterAssignedTo) && (
                <span className="absolute -top-1 -end-1 w-3 h-3 bg-primary rounded-full border-2 border-white dark:border-slate-800" />
              )}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden"
            >
              <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-4 mb-4 flex flex-wrap items-end gap-4">
                <div className="min-w-[140px]">
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">الأولوية</label>
                  <select
                    value={filterPriority}
                    onChange={e => setFilterPriority(e.target.value)}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">الكل</option>
                    <option value="low">منخفضة</option>
                    <option value="normal">عادية</option>
                    <option value="high">عالية</option>
                    <option value="urgent">عاجلة</option>
                  </select>
                </div>
                <div className="min-w-[140px]">
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">القسم</label>
                  <select
                    value={filterDepartment ?? ""}
                    onChange={e => setFilterDepartment(e.target.value ? parseInt(e.target.value) : undefined)}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">الكل</option>
                    {departments.map((d: Department) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="min-w-[140px]">
                  <label className="block text-xs font-bold text-slate-500 mb-1.5">الموظف المعين</label>
                  <select
                    value={filterAssignedTo ?? ""}
                    onChange={e => setFilterAssignedTo(e.target.value ? parseInt(e.target.value) : undefined)}
                    className="w-full text-sm px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-white outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">الكل</option>
                    {usersList.map((u: User) => (
                      <option key={u.id} value={u.id}>{u.full_name}</option>
                    ))}
                  </select>
                </div>
                {(filterPriority || filterDepartment || filterAssignedTo) && (
                  <button
                    onClick={() => { setFilterPriority(""); setFilterDepartment(undefined); setFilterAssignedTo(undefined); }}
                    className="text-xs font-bold text-red-500 hover:text-red-600 px-3 py-2 hover:bg-red-50 dark:hover:bg-red-500/10 rounded-xl transition-colors flex items-center gap-1"
                  >
                    <X className="w-3 h-3" />
                    مسح الفلاتر
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="flex-1 flex flex-col xl:flex-row overflow-hidden px-4 md:px-6 lg:px-8 pb-4 md:pb-6 lg:pb-8 min-h-0 gap-4 xl:gap-5 xl:items-stretch xl:min-h-[calc(100dvh-6rem)]">
        
        <div className={cn(
          "flex-1 min-w-0 min-h-[320px] xl:min-h-[min(560px,calc(100dvh-11rem))] bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/90 dark:border-slate-600/50 shadow-sm overflow-hidden flex flex-col transition-all ring-1 ring-slate-100 dark:ring-slate-700/40",
          selectedTicketId && "hidden xl:flex",
        )}>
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
          {selectedTicketId && (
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
                className="fixed xl:static inset-y-0 start-0 w-full max-w-full md:max-w-[min(560px,100%)] xl:max-w-none xl:flex-1 xl:min-w-0 bg-gradient-to-b from-white via-slate-50/50 to-slate-100/40 dark:from-slate-900 dark:via-slate-900/95 dark:to-slate-950 shadow-2xl xl:shadow-sm z-50 flex flex-col h-full max-h-[100dvh] xl:max-h-none border-e xl:border-s xl:border-e-0 border-slate-200 dark:border-slate-800 xl:ms-6 xl:rounded-2xl overflow-x-hidden min-h-0"
              >
                <div className="p-4 md:p-5 xl:p-7 xl:px-8 border-b border-slate-200/80 dark:border-slate-700/80 flex flex-wrap items-start gap-3 justify-between bg-white/90 dark:bg-slate-900/95 backdrop-blur-sm shrink-0">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                      <TicketIcon className="w-5 h-5 text-primary" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-black text-lg text-slate-900 dark:text-white truncate">تفاصيل التذكرة</h3>
                      <p className="text-xs font-mono text-slate-500 truncate">
                        #{selectedTicket?.ticket_number ?? selectedTicketId}
                        {selectedTicket?.assigned_to_name ? (
                          <span className="text-slate-400 ms-2">— {selectedTicket.assigned_to_name}</span>
                        ) : null}
                      </p>
                      {selectedTicket?.created_by_name ? (
                        <p className="text-[11px] text-slate-400 mt-0.5 truncate">أنشأها: {selectedTicket.created_by_name}</p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => selectedTicket?.customer_phone && navigateToInbox(selectedTicket.customer_phone, selectedTicket.channel)}
                      disabled={!selectedTicket?.customer_phone}
                      className="px-3 py-2 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-colors border border-emerald-200 dark:border-emerald-500/30 disabled:opacity-40"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      محادثة العميل
                    </button>
                    <button type="button" onClick={() => setSelectedTicketId(null)} className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 transition-colors shrink-0">
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>
                
                {ticketDetailLoading && !selectedTicket ? (
                  <div className="flex-1 flex items-center justify-center p-12">
                    <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
                  </div>
                ) : ticketDetailError ? (
                  <div className="flex-1 p-6 text-sm text-red-600 font-bold">
                    {(ticketDetailError as Error).message || "تعذر تحميل التذكرة"}
                  </div>
                ) : selectedTicket ? (
                <>
                <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 md:p-6 xl:p-8 xl:px-9 space-y-6 md:space-y-8">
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

                  {slaInfo && selectedTicket.status !== "closed" && selectedTicket.status !== "resolved" && (
                    <div className={cn(
                      "flex items-center gap-3 p-3 rounded-xl border text-sm font-bold",
                      slaInfo.isOverdue
                        ? "bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-500/30 text-red-700 dark:text-red-400"
                        : slaInfo.isWarning
                          ? "bg-amber-50 dark:bg-amber-500/10 border-amber-200 dark:border-amber-500/30 text-amber-700 dark:text-amber-400"
                          : "bg-emerald-50 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-400"
                    )}>
                      {slaInfo.isOverdue ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Timer className="w-4 h-4 shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <span>{slaInfo.isOverdue ? "تجاوز SLA" : "SLA"}: </span>
                        <span className="font-black">{slaInfo.diffHrs}س {slaInfo.diffMins}د</span>
                        <span className="text-xs font-medium opacity-75 ms-2">{slaInfo.isOverdue ? "متأخرة" : "متبقي"}</span>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2">
                      تعديل الحقول
                      <Edit3 className="w-3 h-3" />
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                      <div className="min-w-0">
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
                      <div className="min-w-0">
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
                      <div className="min-w-0 sm:col-span-1">
                        <label className="text-xs text-slate-500 mb-1 block flex items-center gap-1"><UserPlus className="w-3 h-3" /> الموظف المسؤول</label>
                        <select
                          value={selectedTicket.assigned_to || ""}
                          onChange={(e) => handleUpdateField("assigned_to" as keyof UpdateTicketRequest, e.target.value ? parseInt(e.target.value) : null)}
                          className="w-full text-sm px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white outline-none cursor-pointer"
                        >
                          <option value="">غير معيّن</option>
                          {usersList.map(u => <option key={u.id} value={u.id}>{u.full_name}</option>)}
                        </select>
                      </div>
                      <div className="min-w-0 sm:col-span-1">
                        <label className="text-xs text-slate-500 mb-1 block flex items-center gap-1"><Building2 className="w-3 h-3" /> القسم</label>
                        <select
                          value={selectedTicket.department_id || ""}
                          onChange={(e) => handleUpdateField("department_id" as keyof UpdateTicketRequest, e.target.value ? parseInt(e.target.value) : null)}
                          className="w-full text-sm px-2 py-1 rounded border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-700 text-slate-800 dark:text-white outline-none cursor-pointer"
                        >
                          <option value="">بدون قسم</option>
                          {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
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
                      <div className="space-y-3 max-h-[min(28rem,50vh)] overflow-y-auto">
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

                  {attachmentsList.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                        <Paperclip className="w-3 h-3" />
                        المرفقات ({attachmentsList.length})
                      </h4>
                      <div className="space-y-1.5">
                        {attachmentsList.map((a) => (
                          <a
                            key={a.id}
                            href={a.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 text-xs bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-700 rounded-lg px-3 py-2 hover:border-primary/30 transition-colors group"
                          >
                            <FileText className="w-3.5 h-3.5 text-slate-400 group-hover:text-primary shrink-0" />
                            <span className="flex-1 truncate font-medium text-slate-700 dark:text-slate-300">{a.file_name}</span>
                            <span className="text-[10px] text-slate-400">{a.uploaded_by_name}</span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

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
                              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{summary}</p>
                            </div>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                </div>

                <div className="p-4 md:p-6 xl:p-8 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 shrink-0 relative">
                  {showMentionDropdown && filteredMentionUsers.length > 0 && (
                    <div className="absolute bottom-full left-4 right-4 mb-2 max-h-40 overflow-y-auto bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg z-10">
                      {filteredMentionUsers.map((u: User) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => insertMention(u.full_name || "")}
                          className="w-full text-start px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-2"
                        >
                          <AtSign className="w-3.5 h-3.5 text-slate-400" />
                          {u.full_name}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2 mb-2">
                    <button
                      onClick={() => setNoteType("internal")}
                      className={cn("text-xs font-bold px-3 py-1.5 rounded-lg transition-colors", noteType === "internal" ? "bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-400" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700")}
                    >
                      ملاحظة داخلية
                    </button>
                    <button
                      onClick={() => setNoteType("public")}
                      className={cn("text-xs font-bold px-3 py-1.5 rounded-lg transition-colors", noteType === "public" ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400" : "text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700")}
                    >
                      رد للعميل
                    </button>
                  </div>
                  <div className="flex gap-2 items-end">
                    <textarea
                      ref={noteTextareaRef}
                      value={noteText}
                      onChange={handleNoteTextChange}
                      placeholder={noteType === "internal" ? "أضف ملاحظة داخلية... (@ لإشارة موظف)" : "اكتب رداً للعميل..."}
                      rows={2}
                      className={cn(
                        "flex-1 text-sm px-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-slate-800 dark:text-white outline-none focus:ring-2 resize-none min-h-[44px]",
                        noteType === "internal" ? "border-amber-200 dark:border-amber-500/30 focus:ring-amber-200/30" : "border-emerald-200 dark:border-emerald-500/30 focus:ring-emerald-200/30"
                      )}
                    />
                    <button
                      type="button"
                      onClick={handleSendNote}
                      disabled={!noteText.trim() || addNoteMutation.isPending}
                      className="shrink-0 h-11 w-11 rounded-xl bg-primary text-white flex items-center justify-center disabled:opacity-50 hover:bg-primary/90 transition-colors"
                    >
                      {addNoteMutation.isPending ? (
                        <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <Send className="w-4 h-4 rtl:-scale-x-100" />
                      )}
                    </button>
                  </div>
                </div>
                </>
                ) : (
                  <div className="flex-1 flex items-center justify-center p-8 text-slate-500 text-sm font-medium">
                    لم يتم العثور على التذكرة
                  </div>
                )}
              </motion.div>
            </>
          )}
        </AnimatePresence>

      </div>

      <AnimatePresence>
        {showCreateModal && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]"
              onClick={() => setShowCreateModal(false)}
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[520px] max-h-[90vh] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl z-[60] flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between shrink-0">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">تذكرة جديدة</h3>
                <button type="button" onClick={() => setShowCreateModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="p-5 space-y-4 overflow-y-auto flex-1">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">الموضوع *</label>
                  <input
                    type="text"
                    value={createForm.subject}
                    onChange={e => setCreateForm(f => ({ ...f, subject: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">اسم العميل *</label>
                    <input
                      type="text"
                      value={createForm.customer_name}
                      onChange={e => setCreateForm(f => ({ ...f, customer_name: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none focus:ring-2 focus:ring-primary/20"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">القناة</label>
                    <select
                      value={createForm.channel}
                      onChange={e => setCreateForm(f => ({ ...f, channel: e.target.value as CreateTicketRequest["channel"] }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none"
                    >
                      <option value="whatsapp">واتساب</option>
                      <option value="telegram">تليجرام</option>
                      <option value="email">بريد</option>
                      <option value="phone">هاتف</option>
                      <option value="social">وسائل التواصل</option>
                      <option value="chat">دردشة</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">الهاتف</label>
                    <input
                      type="text"
                      value={createForm.customer_phone}
                      onChange={e => setCreateForm(f => ({ ...f, customer_phone: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">البريد</label>
                    <input
                      type="email"
                      value={createForm.customer_email}
                      onChange={e => setCreateForm(f => ({ ...f, customer_email: e.target.value }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">القسم</label>
                    <select
                      value={createForm.department_id ?? ""}
                      onChange={e => setCreateForm(f => ({ ...f, department_id: e.target.value ? parseInt(e.target.value, 10) : undefined }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none"
                    >
                      <option value="">—</option>
                      {departments.map((d: Department) => (
                        <option key={d.id} value={d.id}>{d.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-500 mb-1">الأولوية</label>
                    <select
                      value={createForm.priority}
                      onChange={e => setCreateForm(f => ({ ...f, priority: e.target.value as CreateTicketRequest["priority"] }))}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none"
                    >
                      <option value="low">منخفضة</option>
                      <option value="normal">عادية</option>
                      <option value="high">عالية</option>
                      <option value="urgent">عاجلة</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1">الوصف</label>
                  <textarea
                    value={createForm.description}
                    onChange={e => setCreateForm(f => ({ ...f, description: e.target.value }))}
                    rows={4}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2 px-3 text-sm outline-none resize-none"
                  />
                </div>
              </div>
              <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleCreateTicket}
                  disabled={!createForm.subject.trim() || !createForm.customer_name.trim() || createTicketMutation.isPending}
                  className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold disabled:opacity-50 hover:bg-primary/90"
                >
                  {createTicketMutation.isPending ? "جاري..." : "إنشاء"}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}