import React, { useState } from "react";
import { useListDepartments, useCreateDepartment, useUpdateDepartment, useDeleteDepartment, useListUsers } from "@workspace/api-client-react";
import type { Department, User } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, Plus, Users, Ticket, MoreHorizontal, Edit, Trash, AlertTriangle, X, Loader2, UserCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface DeptForm {
  name: string;
  description: string;
  color: string;
}

const defaultForm: DeptForm = { name: "", description: "", color: "#E85C36" };
const deptColors = ["#E85C36", "#2563EB", "#10B981", "#F59E0B", "#8B5CF6", "#EC4899", "#0EA5E9", "#DC2626"];

export default function Departments() {
  const { data: departments, isLoading, refetch } = useListDepartments();
  const { data: allUsers } = useListUsers();
  const createMutation = useCreateDepartment();
  const updateMutation = useUpdateDepartment();
  const deleteMutation = useDeleteDepartment();

  const [selectedDeptId, setSelectedDeptId] = useState<number | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<DeptForm>(defaultForm);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const openCreate = () => {
    setForm(defaultForm);
    setEditingId(null);
    setShowModal(true);
  };

  const openEdit = (dept: Department) => {
    setForm({ name: dept.name, description: dept.description || "", color: dept.color || "#E85C36" });
    setEditingId(dept.id);
    setShowModal(true);
    setSelectedDeptId(null);
  };

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await updateMutation.mutateAsync({ id: editingId, data: { name: form.name, description: form.description, color: form.color } });
      } else {
        await createMutation.mutateAsync({ data: { name: form.name, description: form.description, color: form.color } });
      }
      await refetch();
      setShowModal(false);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "فشل حفظ القسم");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      setActionError(null);
      await deleteMutation.mutateAsync({ id });
      await refetch();
      setConfirmDeleteId(null);
      setSelectedDeptId(null);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "فشل حذف القسم");
    }
  };

  const getDeptMembers = (deptId: number): User[] => {
    if (!allUsers) return [];
    return (allUsers as User[]).filter((u) => u.department_id === deptId);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {actionError && (
        <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl p-3 text-sm text-red-700 dark:text-red-400 font-medium flex items-center justify-between">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="p-1 hover:bg-red-100 dark:hover:bg-red-500/20 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">الأقسام</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">تنظيم فرق العمل وتحديد الصلاحيات</p>
        </div>
        <button
          onClick={openCreate}
          data-tour="create-department"
          className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:-translate-y-0.5 transition-all"
        >
          <Plus className="w-5 h-5" />
          إضافة قسم
        </button>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1,2,3,4].map(i => (
            <div key={i} className="h-48 bg-slate-100 dark:bg-slate-800 animate-pulse rounded-2xl border border-slate-200 dark:border-slate-700"></div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(departments as Department[] | undefined)?.map((dept, i) => {
            const members = getDeptMembers(dept.id);
            return (
              <motion.div 
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.1 }}
                key={dept.id}
                className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm hover:shadow-md transition-all group relative"
              >
                <div className="flex items-start justify-between mb-4 relative z-10">
                  <div 
                    className={cn("w-12 h-12 rounded-xl flex items-center justify-center text-white text-xl shadow-md", 
                      !dept.color ? "bg-primary" : ""
                    )}
                    style={dept.color ? { backgroundColor: dept.color } : {}}
                  >
                    <Building2 className="w-6 h-6" />
                  </div>
                  <div className="relative">
                    <button 
                      onClick={() => setSelectedDeptId(selectedDeptId === dept.id ? null : dept.id)}
                      className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                    >
                      <MoreHorizontal className="w-5 h-5" />
                    </button>
                    
                    <AnimatePresence>
                      {selectedDeptId === dept.id && (
                        <>
                          <div className="fixed inset-0 z-40" onClick={() => setSelectedDeptId(null)}></div>
                          <motion.div 
                            initial={{ opacity: 0, y: 10, scale: 0.95 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.95 }}
                            className="absolute end-0 top-full mt-2 w-40 bg-white dark:bg-slate-800 rounded-xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 py-1"
                          >
                            <button
                              onClick={() => openEdit(dept)}
                              className="w-full px-4 py-2 text-start text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 transition-colors"
                            >
                              <Edit className="w-4 h-4" /> تعديل
                            </button>
                            <div className="h-px bg-slate-100 dark:bg-slate-700 my-1"></div>
                            <button
                              onClick={() => { setConfirmDeleteId(dept.id); setSelectedDeptId(null); }}
                              className="w-full px-4 py-2 text-start text-sm font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2 transition-colors"
                            >
                              <Trash className="w-4 h-4" /> حذف
                            </button>
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
                
                <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2 relative z-10">{dept.name}</h3>
                <p className="text-sm text-slate-500 mb-4 h-10 line-clamp-2 relative z-10">{dept.description || 'قسم في نظام الدعم الفني لخدمة العملاء'}</p>
                
                {members.length > 0 && (
                  <div className="mb-4 relative z-10">
                    <div className="flex items-center gap-1 flex-wrap">
                      {members.slice(0, 4).map((m) => (
                        <span key={m.id} className="inline-flex items-center gap-1 text-xs font-medium bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 px-2 py-1 rounded-lg border border-slate-100 dark:border-slate-700/50">
                          <UserCircle className="w-3 h-3 text-slate-400" />
                          {m.full_name}
                        </span>
                      ))}
                      {members.length > 4 && (
                        <span className="text-xs font-bold text-slate-400 px-1">+{members.length - 4}</span>
                      )}
                    </div>
                  </div>
                )}
                
                <div className="flex items-center gap-4 pt-4 border-t border-slate-100 dark:border-slate-700 relative z-10">
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 font-bold bg-slate-50 dark:bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                    <Users className="w-4 h-4 text-primary" />
                    {dept.members_count || 0} موظف
                  </div>
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 font-bold bg-slate-50 dark:bg-slate-900/50 px-3 py-1.5 rounded-lg border border-slate-100 dark:border-slate-700/50">
                    <Ticket className="w-4 h-4 text-emerald-500" />
                    {dept.tickets_count || 0} تذكرة
                  </div>
                </div>
              </motion.div>
            );
          })}
          {!departments?.length && !isLoading && (
            <div className="col-span-full py-12 text-center bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 flex flex-col items-center">
              <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-1">لا توجد أقسام بعد</h3>
              <p className="text-slate-500 mb-4 text-sm">قم بإنشاء قسمك الأول لتنظيم سير العمل</p>
              <button
                onClick={openCreate}
                className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-sm hover:bg-primary/90 transition-all"
              >
                <Plus className="w-5 h-5" /> إنشاء قسم جديد
              </button>
            </div>
          )}
        </div>
      )}

      <AnimatePresence>
        {showModal && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={() => setShowModal(false)} />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[500px] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">{editingId ? "تعديل القسم" : "إضافة قسم جديد"}</h3>
                <button onClick={() => setShowModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="p-5 space-y-5">
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">اسم القسم *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white font-medium"
                    placeholder="مثال: خدمة العملاء"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">وصف القسم</label>
                  <textarea
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    rows={3}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none text-slate-800 dark:text-white font-medium resize-none"
                    placeholder="وصف مختصر للقسم..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-slate-600 dark:text-slate-400 mb-2">لون القسم</label>
                  <div className="flex gap-2 flex-wrap">
                    {deptColors.map(c => (
                      <button
                        key={c}
                        onClick={() => setForm(f => ({ ...f, color: c }))}
                        className={`w-8 h-8 rounded-full border-2 hover:scale-110 transition-transform ${form.color === c ? "border-slate-800 dark:border-white scale-110 ring-2 ring-offset-2 ring-slate-400" : "border-transparent"}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="p-5 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-3">
                <button onClick={() => setShowModal(false)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                  إلغاء
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving || !form.name.trim()}
                  className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingId ? "حفظ التعديلات" : "إنشاء القسم"}
                </button>
              </div>
            </motion.div>
          </>
        )}

        {confirmDeleteId && (
          <>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50" onClick={() => setConfirmDeleteId(null)} />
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
              <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">هل أنت متأكد من حذف هذا القسم؟ لا يمكن التراجع عن هذا الإجراء.</p>
              <div className="flex justify-end gap-3">
                <button onClick={() => setConfirmDeleteId(null)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                  إلغاء
                </button>
                <button
                  onClick={() => handleDelete(confirmDeleteId)}
                  className="bg-red-500 text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-red-500/20 hover:bg-red-600 transition-all flex items-center gap-2"
                >
                  {deleteMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  حذف القسم
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
