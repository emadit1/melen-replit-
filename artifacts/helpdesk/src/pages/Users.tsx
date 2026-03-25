import React, { useState } from "react";
import { useListUsers, useUpdateUser, useDeleteUser, useCreateUser, useListDepartments } from "@workspace/api-client-react";
import type { User, Department, UpdateUserRequest, CreateUserRequest } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Search, MoreHorizontal, ShieldCheck, UserCog, Mail, Briefcase, ChevronDown, Edit, Trash, X, Loader2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

type RoleFilter = "all" | "admin" | "supervisor" | "agent";

interface UserForm {
  full_name: string;
  email: string;
  role: "admin" | "supervisor" | "agent";
  department_id: number | null;
  password: string;
}

const emptyForm: UserForm = { full_name: "", email: "", role: "agent", department_id: null, password: "" };

export default function Users() {
  const { data: users, isLoading, refetch } = useListUsers();
  const { data: departments } = useListDepartments();
  const updateMutation = useUpdateUser();
  const deleteMutation = useDeleteUser();
  const createMutation = useCreateUser();

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");
  const [deptFilter, setDeptFilter] = useState<number | "all">("all");
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
  const [showRoleDropdown, setShowRoleDropdown] = useState(false);
  const [showDeptDropdown, setShowDeptDropdown] = useState(false);

  const [editModal, setEditModal] = useState(false);
  const [createModal, setCreateModal] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [form, setForm] = useState<UserForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [deleteConfirmId, setDeleteConfirmId] = useState<number | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const deptList = (departments || []) as Department[];

  const filtered = (users || []).filter((u: User) => {
    const matchesSearch = !search || u.full_name?.includes(search) || u.email.includes(search);
    const matchesRole = roleFilter === "all" || u.role === roleFilter;
    const matchesDept = deptFilter === "all" || u.department_id === deptFilter;
    return matchesSearch && matchesRole && matchesDept;
  });

  const openEdit = (user: User) => {
    setEditingUser(user);
    setForm({
      full_name: user.full_name,
      email: user.email,
      role: user.role as "admin" | "supervisor" | "agent",
      department_id: user.department_id ?? null,
      password: "",
    });
    setEditModal(true);
    setSelectedUserId(null);
  };

  const openCreate = () => {
    setForm(emptyForm);
    setCreateModal(true);
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    setSaving(true);
    try {
      const data: UpdateUserRequest = {
        full_name: form.full_name,
        email: form.email,
        role: form.role,
        department_id: form.department_id,
      };
      if (form.password) data.password = form.password;
      await updateMutation.mutateAsync({ id: editingUser.id, data });
      await refetch();
      setEditModal(false);
      setActionError(null);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "فشل تحديث المستخدم");
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async () => {
    if (!form.full_name || !form.email || !form.password) return;
    setSaving(true);
    try {
      const createData: CreateUserRequest = {
        full_name: form.full_name,
        email: form.email,
        role: form.role,
        department_id: form.department_id,
        password: form.password,
      };
      await createMutation.mutateAsync({ data: createData });
      await refetch();
      setCreateModal(false);
      setActionError(null);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "فشل إنشاء المستخدم");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteMutation.mutateAsync({ id });
      await refetch();
      setDeleteConfirmId(null);
      setActionError(null);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "فشل حذف المستخدم");
    }
  };

  const handleToggleActive = async (user: User) => {
    try {
      const toggleData: UpdateUserRequest = { is_active: user.is_active === false ? true : false };
      await updateMutation.mutateAsync({ id: user.id, data: toggleData });
      await refetch();
      setSelectedUserId(null);
    } catch {}
  };

  const roleLabels: Record<string, string> = { admin: "مدير نظام", supervisor: "مشرف", agent: "وكيل دعم" };

  const renderUserForm = (isCreate: boolean) => (
    <div className="p-5 space-y-4">
      <div>
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">الاسم الكامل *</label>
        <input
          type="text"
          value={form.full_name}
          onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white font-medium"
          placeholder="مثال: أحمد محمد"
        />
      </div>
      <div>
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">البريد الإلكتروني *</label>
        <input
          type="email"
          value={form.email}
          onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white font-medium"
          placeholder="ahmed@example.com"
          dir="ltr"
        />
      </div>
      <div>
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">الدور *</label>
        <select
          value={form.role}
          onChange={e => setForm(f => ({ ...f, role: e.target.value as "admin" | "supervisor" | "agent" }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white font-medium"
        >
          <option value="agent">وكيل دعم</option>
          <option value="supervisor">مشرف</option>
          <option value="admin">مدير نظام</option>
        </select>
      </div>
      <div>
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">القسم</label>
        <select
          value={form.department_id ?? ""}
          onChange={e => setForm(f => ({ ...f, department_id: e.target.value ? parseInt(e.target.value) : null }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white font-medium"
        >
          <option value="">بدون قسم</option>
          {deptList.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">
          {isCreate ? "كلمة المرور *" : "كلمة مرور جديدة (اتركها فارغة للإبقاء)"}
        </label>
        <input
          type="password"
          value={form.password}
          onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white font-medium"
          placeholder={isCreate ? "أدخل كلمة المرور" : "اترك فارغاً للإبقاء على الحالية"}
        />
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto h-full flex flex-col">
      {actionError && (
        <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 mb-4 text-sm text-red-700 dark:text-red-400 font-medium flex items-center justify-between shrink-0">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="p-1 hover:bg-red-100 dark:hover:bg-red-500/20 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 shrink-0">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">المستخدمين</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">إدارة فريق العمل والصلاحيات</p>
        </div>
        <button
          data-tour="add-user"
          onClick={openCreate}
          className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:-translate-y-0.5 transition-all"
        >
          <Plus className="w-5 h-5" />
          مستخدم جديد
        </button>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm flex flex-col min-h-0 flex-1 overflow-hidden">
        <div className="p-4 md:p-6 border-b border-slate-100 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 flex flex-col sm:flex-row justify-between gap-4">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="ابحث بالاسم أو البريد..." 
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 ps-11 pe-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all shadow-sm"
            />
          </div>
          <div className="flex gap-2">
            <div className="relative">
              <button
                onClick={() => { setShowRoleDropdown(!showRoleDropdown); setShowDeptDropdown(false); }}
                className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {roleFilter === "all" ? "كل الأدوار" : roleLabels[roleFilter]} <ChevronDown className="w-4 h-4" />
              </button>
              <AnimatePresence>
                {showRoleDropdown && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowRoleDropdown(false)} />
                    <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 5 }} className="absolute top-full mt-2 end-0 w-40 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 z-50 py-1">
                      {(["all", "admin", "supervisor", "agent"] as RoleFilter[]).map(r => (
                        <button key={r} onClick={() => { setRoleFilter(r); setShowRoleDropdown(false); }} className={cn("w-full px-4 py-2 text-start text-sm font-bold transition-colors", roleFilter === r ? "text-primary bg-primary/5" : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50")}>
                          {r === "all" ? "كل الأدوار" : roleLabels[r]}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="relative">
              <button
                onClick={() => { setShowDeptDropdown(!showDeptDropdown); setShowRoleDropdown(false); }}
                className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                {deptFilter === "all" ? "كل الأقسام" : deptList.find(d => d.id === deptFilter)?.name || "—"} <ChevronDown className="w-4 h-4" />
              </button>
              <AnimatePresence>
                {showDeptDropdown && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowDeptDropdown(false)} />
                    <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 5 }} className="absolute top-full mt-2 end-0 w-48 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 z-50 py-1 max-h-60 overflow-y-auto">
                      <button onClick={() => { setDeptFilter("all"); setShowDeptDropdown(false); }} className={cn("w-full px-4 py-2 text-start text-sm font-bold transition-colors", deptFilter === "all" ? "text-primary bg-primary/5" : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50")}>
                        كل الأقسام
                      </button>
                      {deptList.map(d => (
                        <button key={d.id} onClick={() => { setDeptFilter(d.id); setShowDeptDropdown(false); }} className={cn("w-full px-4 py-2 text-start text-sm font-bold transition-colors", deptFilter === d.id ? "text-primary bg-primary/5" : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50")}>
                          {d.name}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto flex-1">
          <table className="w-full text-start">
            <thead className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-500 text-xs font-bold uppercase sticky top-0 z-10 backdrop-blur-md">
              <tr>
                <th className="px-6 py-4 text-start font-bold">المستخدم</th>
                <th className="px-6 py-4 text-start font-bold">الدور</th>
                <th className="px-6 py-4 text-start font-bold">القسم</th>
                <th className="px-6 py-4 text-start font-bold">الحالة</th>
                <th className="px-6 py-4 text-end">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 bg-white dark:bg-transparent">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="text-center py-12">
                    <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin mx-auto"></div>
                  </td>
                </tr>
              ) : filtered.map((user: User, i: number) => (
                <motion.tr 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  key={user.id} 
                  className="hover:bg-slate-50/50 dark:hover:bg-slate-700/20 transition-colors group"
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="relative">
                        <img 
                          src={user.avatar_url || `https://ui-avatars.com/api/?name=${user.full_name || 'U'}&background=E85C36&color=fff`} 
                          alt="" 
                          className="w-10 h-10 rounded-full border-2 border-white dark:border-slate-800 shadow-sm"
                        />
                        <span className={cn("absolute bottom-0 end-0 w-3 h-3 rounded-full border-2 border-white dark:border-slate-800", user.is_active !== false ? "bg-emerald-500" : "bg-slate-400")}></span>
                      </div>
                      <div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white mb-0.5 group-hover:text-primary transition-colors">{user.full_name}</div>
                        <div className="text-xs text-slate-500 font-medium flex items-center gap-1">
                          <Mail className="w-3 h-3" />
                          <span dir="ltr">{user.email}</span>
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold border", 
                      user.role === 'admin' ? "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/30" : 
                      user.role === 'supervisor' ? "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-400 dark:border-blue-500/30" : 
                      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-500/20 dark:text-slate-400 dark:border-slate-500/30"
                    )}>
                      {user.role === 'admin' ? <ShieldCheck className="w-3.5 h-3.5" /> : <UserCog className="w-3.5 h-3.5" />}
                      {roleLabels[user.role] || user.role}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 w-max px-3 py-1.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                      <Briefcase className="w-4 h-4 text-slate-400" />
                      {user.department_name || 'بدون قسم'}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={cn("text-xs font-bold px-2.5 py-1 rounded-md border", 
                      user.is_active !== false ? "bg-emerald-50 text-emerald-600 border-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20" : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
                    )}>
                      {user.is_active !== false ? 'نشط' : 'معطل'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-end relative">
                    <button 
                      onClick={() => setSelectedUserId(selectedUserId === user.id ? null : user.id)}
                      className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-all"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>

                    <AnimatePresence>
                      {selectedUserId === user.id && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setSelectedUserId(null)}></div>
                          <motion.div 
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                            className="absolute end-10 top-1/2 -translate-y-1/2 w-48 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 py-1"
                          >
                            <button
                              onClick={() => openEdit(user)}
                              className="w-full px-4 py-2 text-start text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 transition-colors"
                            >
                              <Edit className="w-4 h-4 text-blue-500" /> تعديل البيانات
                            </button>
                            <div className="h-px bg-slate-100 dark:bg-slate-700 my-1"></div>
                            <button
                              onClick={() => handleToggleActive(user)}
                              className={cn("w-full px-4 py-2 text-start text-sm font-bold flex items-center gap-2 transition-colors", user.is_active !== false ? "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50" : "text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10")}
                            >
                              <ShieldCheck className="w-4 h-4" /> {user.is_active !== false ? "تعطيل الحساب" : "تنشيط الحساب"}
                            </button>
                            <button
                              onClick={() => { setDeleteConfirmId(user.id); setDeleteConfirmName(user.full_name); setSelectedUserId(null); }}
                              className="w-full px-4 py-2 text-start text-sm font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2 transition-colors"
                            >
                              <Trash className="w-4 h-4" /> حذف الحساب
                            </button>
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </td>
                </motion.tr>
              ))}
              {filtered.length === 0 && !isLoading && (
                <tr>
                  <td colSpan={5} className="py-12 text-center">
                     <div className="w-16 h-16 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4 border border-slate-100 dark:border-slate-700">
                        <UserCog className="w-8 h-8 text-slate-400" />
                     </div>
                     <h3 className="font-bold text-slate-700 dark:text-slate-300">لا يوجد مستخدمين</h3>
                     <p className="text-sm text-slate-500 mt-1">قم بإضافة مستخدمين لفريق الدعم الخاص بك</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AnimatePresence>
        {(editModal || createModal) && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={() => { setEditModal(false); setCreateModal(false); }} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[500px] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">{createModal ? "إضافة مستخدم جديد" : "تعديل المستخدم"}</h3>
                <button onClick={() => { setEditModal(false); setCreateModal(false); }} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              {renderUserForm(createModal)}
              <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-3">
                <button onClick={() => { setEditModal(false); setCreateModal(false); }} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                  إلغاء
                </button>
                <button
                  onClick={createModal ? handleCreate : handleSaveEdit}
                  disabled={saving || !form.full_name || !form.email || (createModal && !form.password)}
                  className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {createModal ? "إنشاء المستخدم" : "حفظ التعديلات"}
                </button>
              </div>
            </motion.div>
          </>
        )}

        {deleteConfirmId && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={() => setDeleteConfirmId(null)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[400px] max-w-[90vw] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl z-50 p-6 border border-slate-200 dark:border-slate-700"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-500/10 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5 text-red-500" />
                </div>
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">تأكيد الحذف</h3>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">هل أنت متأكد من حذف حساب <strong>{deleteConfirmName}</strong>؟ لا يمكن التراجع عن هذا الإجراء.</p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setDeleteConfirmId(null)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                  إلغاء
                </button>
                <button
                  onClick={() => handleDelete(deleteConfirmId)}
                  className="bg-red-500 text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-red-500/20 hover:bg-red-600 transition-all flex items-center gap-2"
                >
                  {deleteMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  حذف الحساب
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
