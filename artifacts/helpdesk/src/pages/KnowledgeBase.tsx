import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useGetSettings, useUpdateSettings, getGetSettingsQueryKey } from "@workspace/api-client-react";
import { motion } from "framer-motion";
import {
  BookOpen,
  Plus,
  Search,
  Edit3,
  Trash2,
  Eye,
  EyeOff,
  X,
  Save,
  Building2,
  Loader2,
  FileText,
  AlertCircle,
  CheckCircle2,
  Settings as SettingsIcon,
} from "lucide-react";
import { Link } from "wouter";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { parseCompanyProfileJson, defaultMelenCompanyProfile, type CompanyProfileData } from "@workspace/company-profile";
import { CompanyProfileFormSection } from "@/components/CompanyProfileFormSection";

interface Article {
  id: number;
  title: string;
  content: string;
  category: string | null;
  is_published: boolean;
  created_at: string;
  updated_at: string;
}

/** دمج قديم: كان يُحفظ في company_info كـ JSON بأربعة حقول */
function mergeLegacyKbCompanyInfo(base: CompanyProfileData, companyInfoRaw: string | null | undefined): CompanyProfileData {
  if (!companyInfoRaw || !String(companyInfoRaw).trim()) return base;
  try {
    const leg = JSON.parse(companyInfoRaw) as Record<string, unknown>;
    if (!leg || typeof leg !== "object") return base;
    if (!("return_policy" in leg) && !("branches" in leg)) return base;
    const parts: string[] = [];
    if (typeof leg.working_hours === "string" && leg.working_hours.trim()) {
      parts.push(`أوقات العمل: ${leg.working_hours.trim()}`);
    }
    if (typeof leg.contact_info === "string" && leg.contact_info.trim()) {
      parts.push(`معلومات الاتصال: ${leg.contact_info.trim()}`);
    }
    return {
      ...base,
      return_exchange_policy:
        typeof leg.return_policy === "string" && leg.return_policy.trim()
          ? leg.return_policy
          : base.return_exchange_policy,
      branches: typeof leg.branches === "string" && leg.branches.trim() ? leg.branches : base.branches,
      additional_info: parts.length ? [base.additional_info?.trim(), ...parts].filter(Boolean).join("\n\n") : base.additional_info,
    };
  } catch {
    return base;
  }
}

export default function KnowledgeBase() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<Partial<Article> | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [activeTab, setActiveTab] = useState<"articles" | "company">("articles");
  const [saveError, setSaveError] = useState<string | null>(null);

  const {
    data: settingsData,
    isError: settingsError,
    error: settingsErr,
    isLoading: settingsLoading,
  } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const [companyProfile, setCompanyProfile] = useState<CompanyProfileData>(() => defaultMelenCompanyProfile());
  const [companySaving, setCompanySaving] = useState(false);
  const [companySaved, setCompanySaved] = useState(false);

  useEffect(() => {
    if (!settingsData) return;
    const cp = (settingsData as { company_profile?: unknown }).company_profile;
    const cpStr = typeof cp === "string" ? cp : cp != null ? JSON.stringify(cp) : null;
    let base = parseCompanyProfileJson(cpStr);
    const ci = settingsData.company_info;
    if (ci && typeof ci === "string") {
      base = mergeLegacyKbCompanyInfo(base, ci);
    }
    setCompanyProfile(base);
  }, [settingsData]);

  const { data: articlesRaw, isLoading: articlesLoading } = useQuery<Article[]>({
    queryKey: ["kb-articles"],
    queryFn: async () => {
      const d = await apiFetch<unknown>("/knowledge-base/articles");
      return Array.isArray(d) ? (d as Article[]) : [];
    },
  });
  const articles = Array.isArray(articlesRaw) ? articlesRaw : [];

  const createArticle = useMutation({
    mutationFn: (data: Partial<Article>) =>
      apiFetch("/knowledge-base/articles", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kb-articles"] });
      setEditing(null);
      setIsNew(false);
      setSaveError(null);
    },
    onError: (e: Error) => {
      setSaveError(e.message || "فشل حفظ المقال");
    },
  });

  const updateArticle = useMutation({
    mutationFn: ({ id, ...data }: Partial<Article> & { id: number }) =>
      apiFetch(`/knowledge-base/articles/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["kb-articles"] });
      setEditing(null);
      setSaveError(null);
    },
    onError: (e: Error) => {
      setSaveError(e.message || "فشل تحديث المقال");
    },
  });

  const deleteArticle = useMutation({
    mutationFn: (id: number) => apiFetch(`/knowledge-base/articles/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["kb-articles"] }),
  });

  const filtered = articles.filter(
    (a) => a.title.includes(search) || a.content.includes(search) || (a.category && a.category.includes(search)),
  );

  const handleSave = () => {
    if (!editing) return;
    if (isNew) {
      createArticle.mutate(editing);
    } else if (editing.id) {
      updateArticle.mutate(editing as Article);
    }
  };

  const handleSaveCompanyProfile = async () => {
    if (!isAdmin) return;
    setCompanySaving(true);
    try {
      await updateSettings.mutateAsync({
        data: { company_profile: JSON.stringify(companyProfile) } as Record<string, string>,
      });
      await queryClient.invalidateQueries({ queryKey: getGetSettingsQueryKey() });
      setCompanySaved(true);
      setTimeout(() => setCompanySaved(false), 2000);
    } catch (e) {
      console.error(e);
    } finally {
      setCompanySaving(false);
    }
  };

  const settingsErrMsg =
    settingsError && settingsErr && typeof settingsErr === "object" && "message" in settingsErr
      ? String((settingsErr as { message?: string }).message)
      : "تعذّر تحميل الإعدادات";

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-[#FF7A52] flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-black text-slate-800 dark:text-white">قاعدة المعرفة</h2>
            <p className="text-slate-500 text-sm font-medium">المقالات وملف الشركة الذي يستخدمه سند</p>
          </div>
        </div>
        {activeTab === "articles" && (
          <button
            data-tour="add-article"
            onClick={() => {
              setEditing({ title: "", content: "", category: "", is_published: true });
              setIsNew(true);
            }}
            className="bg-gradient-to-r from-primary to-[#FF7A52] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/25 hover:shadow-primary/40 hover:-translate-y-0.5 transition-all"
          >
            <Plus className="w-5 h-5" />
            مقال جديد
          </button>
        )}
      </div>

      {settingsError && (
        <div className="rounded-2xl border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-4 flex gap-3 items-start">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="text-sm">
            <p className="font-bold text-red-800 dark:text-red-300">فشل تحميل الإعدادات</p>
            <p className="text-red-700/90 dark:text-red-400/90 mt-1">{settingsErrMsg}</p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
              تأكد أن الـ API يعمل ثم أعد التشغيل. إن كان الخطأ عن عمود قاعدة البيانات، أعد تشغيل سيرفر الـ API ليطبّق الترقية التلقائية.
            </p>
          </div>
        </div>
      )}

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
          ملف الشركة (لسند)
        </button>
      </div>

      {activeTab === "company" && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <Building2 className="w-5 h-5 text-primary shrink-0" />
              <div>
                <h3 className="font-bold text-slate-800 dark:text-white">ملف الشركة</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  نفس البيانات في{" "}
                  <Link href="/settings" className="text-primary font-bold hover:underline inline-flex items-center gap-1">
                    <SettingsIcon className="w-3.5 h-3.5" />
                    الإعدادات → ملف الشركة
                  </Link>
                  — يشمل السوشيال، الدفع، السياسات، والحقول المخصصة لسند.
                </p>
              </div>
            </div>
          </div>

          {settingsLoading && !settingsData ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : !isAdmin ? (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              تعديل ملف الشركة متاح لـ <strong>مدير النظام</strong> فقط. يمكنك عرض الإعدادات من الرابط أعلاه إن كانت صلاحيتك تسمح.
            </p>
          ) : (
            <>
              <CompanyProfileFormSection companyProfile={companyProfile} setCompanyProfile={setCompanyProfile} />
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={handleSaveCompanyProfile}
                  disabled={companySaving || settingsError}
                  className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {companySaving ? <Loader2 className="w-4 h-4 animate-spin" /> : companySaved ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  {companySaving ? "جاري الحفظ..." : companySaved ? "تم الحفظ" : "حفظ ملف الشركة"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === "articles" && (
        <>
          {articlesLoading ? (
            <div className="flex items-center justify-center py-24">
              <div className="w-10 h-10 border-4 border-primary/30 border-t-primary rounded-full animate-spin" />
            </div>
          ) : (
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
                      className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-5 transition-colors group"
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
                            <span
                              className={`text-xs font-bold px-2 py-0.5 rounded-full shrink-0 ${article.is_published ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400"}`}
                            >
                              {article.is_published ? "منشور" : "مسودة"}
                            </span>
                          </div>
                          <p className="text-sm text-slate-500 line-clamp-2">{article.content}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing({ ...article });
                              setIsNew(false);
                            }}
                            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateArticle.mutate({ id: article.id, is_published: !article.is_published })}
                            className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 transition-colors"
                          >
                            {article.is_published ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (confirm("حذف هذا المقال؟")) deleteArticle.mutate(article.id);
                            }}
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
        </>
      )}

      {editing &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm"
            onClick={() => {
              setEditing(null);
              setIsNew(false);
              setSaveError(null);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 24 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ type: "spring", duration: 0.35, bounce: 0.15 }}
              onClick={(e) => e.stopPropagation()}
              className="w-[calc(100%-2rem)] max-w-[620px] max-h-[85vh] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <div className="bg-gradient-to-l from-primary to-[#FF7A52] p-5 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-lg bg-white/20 flex items-center justify-center">
                    <FileText className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-white">{isNew ? "مقال جديد" : "تعديل المقال"}</h3>
                    <p className="text-white/70 text-xs">{isNew ? "أضف مقالاً جديداً لقاعدة المعرفة" : "عدّل بيانات المقال"}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setIsNew(false);
                    setSaveError(null);
                  }}
                  className="p-2 rounded-lg hover:bg-white/20 transition-colors text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-4">
                {saveError && (
                  <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 text-sm text-red-700 dark:text-red-400 font-medium flex items-center justify-between">
                    <span>{saveError}</span>
                    <button
                      type="button"
                      onClick={() => setSaveError(null)}
                      className="p-1 hover:bg-red-100 dark:hover:bg-red-500/20 rounded-lg transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    العنوان <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={editing.title || ""}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 text-slate-800 dark:text-white transition-all"
                    placeholder="عنوان المقال..."
                    autoFocus
                  />
                </div>
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 block mb-1.5">التصنيف</label>
                  <input
                    type="text"
                    value={editing.category || ""}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 text-slate-800 dark:text-white transition-all"
                    placeholder="مثال: الشحن، المدفوعات..."
                  />
                </div>
                <div>
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center gap-1.5">
                    المحتوى <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={8}
                    value={editing.content || ""}
                    onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary/40 resize-none text-slate-800 dark:text-white transition-all"
                    placeholder="اكتب محتوى المقال هنا... سيستخدمه سند في الإجابة على أسئلة العملاء"
                  />
                </div>
                <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-primary/30 transition-colors">
                  <input
                    type="checkbox"
                    checked={editing.is_published ?? true}
                    onChange={(e) => setEditing({ ...editing, is_published: e.target.checked })}
                    className="w-4 h-4 rounded border-slate-300 text-primary focus:ring-primary/20"
                  />
                  <div>
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-300 block">نشر المقال</span>
                    <span className="text-xs text-slate-400">اجعله مرئياً لسند لاستخدامه في الردود</span>
                  </div>
                </label>
              </div>
              <div className="p-4 border-t border-slate-100 dark:border-slate-700 flex gap-3 shrink-0 bg-slate-50/50 dark:bg-slate-900/50">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(null);
                    setIsNew(false);
                    setSaveError(null);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-white dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors border border-slate-200 dark:border-slate-600"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!editing.title || !editing.content || createArticle.isPending || updateArticle.isPending}
                  className="flex-1 bg-gradient-to-l from-primary to-[#FF7A52] text-white rounded-xl py-2.5 font-bold flex items-center justify-center gap-2 shadow-lg shadow-primary/20 hover:shadow-primary/40 transition-all disabled:opacity-50 disabled:shadow-none"
                >
                  {createArticle.isPending || updateArticle.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> جاري الحفظ...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" /> حفظ المقال
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </div>,
          document.body,
        )}
    </div>
  );
}
