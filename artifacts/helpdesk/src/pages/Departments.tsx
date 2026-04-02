import React, { useState, useCallback } from "react";
import { useListDepartments, useCreateDepartment, useUpdateDepartment, useDeleteDepartment, useListUsers } from "@workspace/api-client-react";
import type { Department, User } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, Plus, Users, Ticket, MoreHorizontal, Edit, Trash, AlertTriangle, X, Loader2, UserCircle, Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DEPARTMENT_PERMISSION_GROUPS,
  allDepartmentPermissionIds,
  type DepartmentPermissionId,
} from "@workspace/department-permissions";

interface DeptForm {
  name: string;
  description: string;
  color: string;
  permissions: DepartmentPermissionId[];
}

const defaultForm: DeptForm = {
  name: "",
  description: "",
  color: "#E85C36",
  permissions: allDepartmentPermissionIds(),
};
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

  const deptPermissionsFromApi = useCallback((dept: Department): DepartmentPermissionId[] => {
    const all = allDepartmentPermissionIds();
    const raw = dept.permissions;
    if (!raw || !Array.isArray(raw) || raw.length === 0) return all;
    const next = raw.filter((x): x is DepartmentPermissionId => typeof x === "string" && (all as readonly string[]).includes(x));
    return next.length > 0 ? next : all;
  }, []);

  const openCreate = () => {
    setForm({ ...defaultForm, permissions: allDepartmentPermissionIds() });
    setEditingId(null);
    setShowModal(true);
  };

  const openEdit = (dept: Department) => {
    setForm({
      name: dept.name,
      description: dept.description || "",
      color: dept.color || "#E85C36",
      permissions: deptPermissionsFromApi(dept),
    });
    setEditingId(dept.id);
    setShowModal(true);
    setSelectedDeptId(null);
  };

  const togglePermission = (id: DepartmentPermissionId) => {
    setForm((f) => {
      const has = f.permissions.includes(id);
      return {
        ...f,
        permissions: has ? f.permissions.filter((p) => p !== id) : [...f.permissions, id],
      };
    });
  };

  const setGroupPermissions = (groupId: string, checked: boolean) => {
    const group = DEPARTMENT_PERMISSION_GROUPS.find((g) => g.id === groupId);
    if (!group) return;
    const ids = group.items.map((i) => i.id);
    setForm((f) => {
      if (checked) {
        const merged = new Set([...f.permissions, ...ids]);
        return { ...f, permissions: Array.from(merged) as DepartmentPermissionId[] };
      }
      return { ...f, permissions: f.permissions.filter((p) => !ids.includes(p)) };
    });
  };

  const allPerms = allDepartmentPermissionIds();

  const handleSave = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      if (editingId) {
        await updateMutation.mutateAsync({
          id: editingId,
          data: {
            name: form.name,
            description: form.description,
            color: form.color,
            permissions: form.permissions,
          },
        });
      } else {
        await createMutation.mutateAsync({
          data: {
            name: form.name,
            description: form.description,
            color: form.color,
            permissions: form.permissions,
          },
        });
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
              className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-[min(560px,calc(100vw-2rem))] max-h-[min(90vh,800px)] bg-white dark:bg-slate-800 rounded-2xl shadow-2xl z-50 flex flex-col overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">{editingId ? "تعديل القسم" : "إضافة قسم جديد"}</h3>
                <button onClick={() => setShowModal(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700">
                  <X className="w-5 h-5 text-slate-500" />
                </button>
              </div>
              <div className="p-5 space-y-5 overflow-y-auto flex-1 min-h-0">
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
                        type="button"
                        onClick={() => setForm(f => ({ ...f, color: c }))}
                        className={`w-8 h-8 rounded-full border-2 hover:scale-110 transition-transform ${form.color === c ? "border-slate-800 dark:border-white scale-110 ring-2 ring-offset-2 ring-slate-400" : "border-transparent"}`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="border border-slate-100 dark:border-slate-700 rounded-xl p-4 bg-slate-50/80 dark:bg-slate-900/40">
                  <div className="flex items-start gap-2 mb-3">
                    <Shield className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div>
                      <label className="block text-sm font-bold text-slate-800 dark:text-slate-100">صلاحيات القسم</label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        حدد ما يمكن لموظفي هذا القسم الوصول إليه في الواجهة. مستخدم بدور <span className="font-bold text-slate-700 dark:text-slate-300">مدير النظام (admin)</span> يملك كل الصلاحيات تلقائياً بغض النظر عن هذا الإعداد.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 mb-4">
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, permissions: allDepartmentPermissionIds() }))}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, permissions: [] }))}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      إلغاء الكل
                    </button>
                    <span className="text-[10px] text-slate-400 ms-auto self-center">
                      {form.permissions.length} / {allPerms.length}
                    </span>
                  </div>
                  <div className="space-y-4 max-h-[min(40vh,320px)] overflow-y-auto pe-1">
                    {DEPARTMENT_PERMISSION_GROUPS.map((group) => {
                      const groupIds = group.items.map((i) => i.id);
                      const groupAllOn = groupIds.every((id) => form.permissions.includes(id));
                      return (
                        <div key={group.id} className="rounded-lg border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800/80 p-3">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">{group.labelAr}</span>
                            <button
                              type="button"
                              onClick={() => setGroupPermissions(group.id, !groupAllOn)}
                              className="text-[10px] font-bold text-primary hover:underline"
                            >
                              {groupAllOn ? "إلغاء المجموعة" : "تحديد المجموعة"}
                            </button>
                          </div>
                          <div className="space-y-2">
                            {group.items.map((item) => (
                              <label
                                key={item.id}
                                className="flex items-start gap-2 cursor-pointer group"
                              >
                                <input
                                  type="checkbox"
                                  checked={form.permissions.includes(item.id)}
                                  onChange={() => togglePermission(item.id)}
                                  className="mt-1 rounded border-slate-300 text-primary focus:ring-primary/30"
                                />
                                <span className="text-xs text-slate-600 dark:text-slate-300 leading-snug group-hover:text-slate-800 dark:group-hover:text-white">
                                  {item.labelAr}
                                </span>
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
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
