import React, { useState } from "react";
import { useListUsers } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Search, MoreHorizontal, ShieldCheck, UserCog, Mail, Briefcase, ChevronDown, Edit, Trash, Lock } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Users() {
  const { data: users, isLoading } = useListUsers();
  const [search, setSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState<number | null>(null);

  return (
    <div className="max-w-7xl mx-auto h-full flex flex-col">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6 shrink-0">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">المستخدمين</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">إدارة فريق العمل والصلاحيات</p>
        </div>
        <button data-tour="add-user" className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:-translate-y-0.5 transition-all">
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
            <button className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
              كل الأدوار <ChevronDown className="w-4 h-4" />
            </button>
            <button className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
              كل الأقسام <ChevronDown className="w-4 h-4" />
            </button>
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
                <th className="px-6 py-4 text-end">تحديث</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 bg-white dark:bg-transparent">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="text-center py-12">
                    <div className="w-8 h-8 border-4 border-primary/30 border-t-primary rounded-full animate-spin mx-auto"></div>
                  </td>
                </tr>
              ) : users?.filter(u => u.full_name?.includes(search) || u.email.includes(search)).map((user, i) => (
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
                      {user.role === 'admin' ? 'مدير نظام' : user.role === 'supervisor' ? 'مشرف' : 'وكيل دعم'}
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
                      className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-primary/20"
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
                            <button className="w-full px-4 py-2 text-start text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 transition-colors">
                              <Edit className="w-4 h-4 text-blue-500" /> تعديل البيانات
                            </button>
                            <button className="w-full px-4 py-2 text-start text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 transition-colors">
                              <Lock className="w-4 h-4 text-amber-500" /> إعادة تعيين المرور
                            </button>
                            <div className="h-px bg-slate-100 dark:bg-slate-700 my-1"></div>
                            {user.is_active !== false ? (
                              <button className="w-full px-4 py-2 text-start text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 transition-colors">
                                <ShieldCheck className="w-4 h-4 text-slate-500" /> تعطيل الحساب
                              </button>
                            ) : (
                              <button className="w-full px-4 py-2 text-start text-sm font-bold text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 flex items-center gap-2 transition-colors">
                                <ShieldCheck className="w-4 h-4" /> تنشيط الحساب
                              </button>
                            )}
                            <button className="w-full px-4 py-2 text-start text-sm font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2 transition-colors">
                              <Trash className="w-4 h-4" /> حذف الحساب
                            </button>
                          </motion.div>
                        </>
                      )}
                    </AnimatePresence>
                  </td>
                </motion.tr>
              ))}
              {(!users || users.length === 0) && !isLoading && (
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
    </div>
  );
}
