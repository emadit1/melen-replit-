import React, { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useGetSettings, useUpdateSettings } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import { BookOpen, Plus, Search, Edit3, Trash2, Eye, EyeOff, X, Save, Building2, Phone, MapPin, Clock, RefreshCw, CheckCircle2, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

interface Article {
  id: number;
  title: string;
  content: string;
  category: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

interface CompanyInfo {
  return_policy: string;
  branches: string;
  working_hours: string;
  contact_info: string;
}

const defaultCompanyInfo: CompanyInfo = { return_policy: "", branches: "", working_hours: "", contact_info: "" };

export default function KnowledgeBase() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Partial<Article> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [activeTab, setActiveTab] = useState<"articles" | "company">("articles");

  const { data: settingsData } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const [companyInfo, setCompanyInfo] = useState<CompanyInfo>(defaultCompanyInfo);
  const [companySaving, setCompanySaving] = useState(false);
  const [companySaved, setCompanySaved] = useState(false);

  useEffect(() => {
    if (settingsData?.company_info) {
      try {
        const parsed = JSON.parse(settingsData.company_info as string);
        setCompanyInfo({ ...defaultCompanyInfo, ...parsed });
      } catch {}
    }
  }, [settingsData]);

  const { data: articles = [], isLoading } = useQuery<Article[]>({
    queryKey: ["kb-articles"],
    queryFn: () => apiFetch("/knowledge-base/articles"),
  });

  const createArticle = useMutation({
    mutationFn: (data: Partial<Article>) =>
      apiFetch("/knowledge-base/articles", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kb-articles"] });
      setEditing(null);
      setIsNew(false);
    },
  });

  const updateArticle = useMutation({
    mutationFn: ({ id, ...data }: Partial<Article> & { id: number }) =>
      apiFetch(`/knowledge-base/articles/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kb-articles"] });
      setEditing(null);
    },
  });

  const deleteArticle = useMutation({
    mutationFn: (id: number) =>
      apiFetch(`/knowledge-base/articles/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["kb-articles"] }),
  });

  const filtered = articles.filter(
    (a) => a.title.includes(search) || a.content.includes(search) || (a.category && a.category.includes(search))
  );

  const handleSave = () => {
    if (!editing) return;
    if (isNew) {
      createArticle.mutate(editing);
    } else if (editing.id) {
      updateArticle.mutate(editing as Article);
    }
  };

  const handleSaveCompanyInfo = async () => {
    setCompanySaving(true);
    try {
      await updateSettings.mutateAsync({ data: { company_info: JSON.stringify(companyInfo) } as any });
      setCompanySaved(true);
      setTimeout(() => setCompanySaved(false), 2000);
    } catch (e) {
      console.error(e);
    } finally {
      setCompanySaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full">
        <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-[#FF7A52] flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white">قاعدة المعرفة</h2>
            <p className="text-slate-500 text-sm font-medium">المقالات ومعلومات الشركة التي يستخدمها سند</p>
          </div>
        </div>
        {activeTab === "articles" && (
          <button
            data-tour="add-article"
            onClick={() => { setEditing({ title: "", content: "", category: "", is_published: true }); setIsNew(true); }}
            className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/25 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-5 h-5" />
            مقال جديد
          </button>
        )}
      </div>

      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab("articles")}
          className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-colors ${activeTab === "articles" ? "bg-primary text-white shadow-lg shadow-primary/20" : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"}`}
        >
          <BookOpen className="w-4 h-4 inline-block me-1.5 -mt-0.5" />
          المقالات ({articles.length})
        </button>
        <button
          onClick={() => setActiveTab("company")}
          className={`px-5 py-2.5 rounded-xl text-sm font-bold transition-colors ${activeTab === "company" ? "bg-primary text-white shadow-lg shadow-primary/20" : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700"}`}
        >
          <Building2 className="w-4 h-4 inline-block me-1.5 -mt-0.5" />
          معلومات الشركة
        </button>
      </div>

      {activeTab === "company" && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-6 space-y-6">
          <div className="flex items-center gap-2 mb-2">
            <Building2 className="w-5 h-5 text-primary" />
            <h3 className="font-bold text-slate-800 dark:text-white">معلومات الشركة</h3>
            <span className="text-xs text-slate-400 font-medium">— تُغذّي سند تلقائياً للإجابة على أسئلة العملاء</span>
          </div>

          <div className="grid gap-5">
            <div>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-primary" />
                سياسة الاستبدال والاسترجاع
              </label>
              <textarea
                rows={4}
                value={companyInfo.return_policy}
                onChange={e => setCompanyInfo(ci => ({ ...ci, return_policy: e.target.value }))}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20 resize-none text-slate-800 dark:text-white"
                placeholder="مثال: يمكن الاستبدال خلال 7 أيام من الاستلام بشرط أن يكون المنتج بحالته الأصلية..."
              />
            </div>
            <div>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-primary" />
                الفروع والعناوين
              </label>
              <textarea
                rows={4}
                value={companyInfo.branches}
                onChange={e => setCompanyInfo(ci => ({ ...ci, branches: e.target.value }))}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20 resize-none text-slate-800 dark:text-white"
                placeholder="مثال: الفرع الرئيسي - الرياض، طريق الملك فهد. فرع جدة - حي الحمراء..."
              />
            </div>
            <div>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" />
                أوقات العمل
              </label>
              <textarea
                rows={3}
                value={companyInfo.working_hours}
                onChange={e => setCompanyInfo(ci => ({ ...ci, working_hours: e.target.value }))}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20 resize-none text-slate-800 dark:text-white"
                placeholder="مثال: من الأحد إلى الخميس، 9 صباحاً - 5 مساءً. الجمعة والسبت إجازة."
              />
            </div>
            <div>
              <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-2">
                <Phone className="w-4 h-4 text-primary" />
                معلومات الاتصال
              </label>
              <textarea
                rows={3}
                value={companyInfo.contact_info}
                onChange={e => setCompanyInfo(ci => ({ ...ci, contact_info: e.target.value }))}
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20 resize-none text-slate-800 dark:text-white"
                placeholder="مثال: هاتف: 920012345، بريد: support@company.sa، واتساب: 966501234567"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handleSaveCompanyInfo}
              disabled={companySaving}
              className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center gap-2"
            >
              {companySaving ? <Loader2 className="w-4 h-4 animate-spin" /> : companySaved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {companySaving ? "جاري الحفظ..." : companySaved ? "تم الحفظ" : "حفظ المعلومات"}
            </button>
          </div>
        </div>
      )}

      {activeTab === "articles" && (
        <>
          <div className="relative">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-4 text-slate-400" />
            <input
              type="text"
              placeholder="ابحث في المقالات..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-3 ps-11 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm">
              <BookOpen className="w-12 h-12 mx-auto text-slate-300 dark:text-slate-600 mb-4" />
              <p className="text-slate-500 font-bold">لا توجد مقالات بعد</p>
              <p className="text-sm text-slate-400 mt-1">أضف مقالات لتدريب سند على الرد على أسئلة عملائك</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {filtered.map((article, i) => (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  key={article.id}
                  className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-5 hover:border-primary/30 transition-colors group"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-2">
                        <h3 className="font-bold text-slate-800 dark:text-white truncate">{article.title}</h3>
                        {article.category && (
                          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                            {article.category}
                          </span>
                        )}
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${article.is_published ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}>
                          {article.is_published ? "منشور" : "مسودة"}
                        </span>
                      </div>
                      <p className="text-sm text-slate-500 line-clamp-2">{article.content}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => { setEditing({ ...article }); setIsNew(false); }}
                        className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 transition-colors"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => updateArticle.mutate({ id: article.id, is_published: !article.is_published })}
                        className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 transition-colors"
                      >
                        {article.is_published ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => { if (confirm("حذف هذا المقال؟")) deleteArticle.mutate(article.id); }}
                        className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-500/10 text-red-500 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </>
      )}

      <AnimatePresence>
        {editing && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" onClick={() => { setEditing(null); setIsNew(false); }} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-4 md:inset-auto md:top-1/2 md:start-1/2 md:w-[600px] md:max-h-[80vh] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700"
              style={{ transform: "translate(50%, -50%)" }}
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between shrink-0">
                <h3 className="font-bold text-lg text-slate-800 dark:text-white">{isNew ? "مقال جديد" : "تعديل المقال"}</h3>
                <button onClick={() => { setEditing(null); setIsNew(false); }} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 block mb-1.5">العنوان</label>
                  <input
                    type="text"
                    value={editing.title || ""}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-white"
                    placeholder="عنوان المقال..."
                  />
                </div>
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 block mb-1.5">التصنيف</label>
                  <input
                    type="text"
                    value={editing.category || ""}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20 text-slate-800 dark:text-white"
                    placeholder="مثال: الشحن، المدفوعات..."
                  />
                </div>
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 block mb-1.5">المحتوى</label>
                  <textarea
                    rows={10}
                    value={editing.content || ""}
                    onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/20 resize-none text-slate-800 dark:text-white"
                    placeholder="اكتب محتوى المقال هنا... سيستخدمه سند في الإجابة على أسئلة العملاء"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.is_published ?? true}
                    onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary/20"
                  />
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-300">نشر المقال (مرئي لسند)</span>
                </label>
              </div>
              <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex gap-3 shrink-0">
                <button
                  onClick={handleSave}
                  disabled={!editing.title || !editing.content || createArticle.isPending || updateArticle.isPending}
                  className="flex-1 bg-primary text-white rounded-xl py-2.5 font-bold flex items-center justify-center gap-2 hover:bg-primary/90 transition-colors disabled:opacity-50"
                >
                  <Save className="w-4 h-4" />
                  {createArticle.isPending || updateArticle.isPending ? "جاري الحفظ..." : "حفظ"}
                </button>
                <button
                  onClick={() => { setEditing(null); setIsNew(false); }}
                  className="px-6 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors"
                >
                  إلغاء
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
