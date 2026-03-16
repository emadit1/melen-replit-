import React, { useState } from "react";
import { useListDepartments } from "@workspace/api-client-react";
import { motion, AnimatePresence } from "framer-motion";
import { Building2, Plus, Users, Ticket, MoreHorizontal, Edit, Trash, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Departments() {
  const { data: departments, isLoading } = useListDepartments();
  const [selectedDeptId, setSelectedDeptId] = useState<number | null>(null);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
        <div>
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">الأقسام</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">تنظيم فرق العمل وتحديد الصلاحيات</p>
        </div>
        <button data-tour="create-department" className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:-translate-y-0.5 transition-all">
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
          {departments?.map((dept, i) => (
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.1 }}
              key={dept.id}
              className="bg-white dark:bg-slate-800 rounded-2xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm hover:shadow-md hover:border-primary/30 transition-all group relative overflow-hidden"
            >
              <div className="absolute top-0 end-0 w-24 h-24 bg-gradient-to-br from-slate-50 to-transparent dark:from-slate-700/50 rounded-full -translate-y-1/2 translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity"></div>
              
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
                          <button className="w-full px-4 py-2 text-start text-sm font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50 flex items-center gap-2 transition-colors">
                            <Edit className="w-4 h-4" /> تعديل
                          </button>
                          <div className="h-px bg-slate-100 dark:bg-slate-700 my-1"></div>
                          <button className="w-full px-4 py-2 text-start text-sm font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-500/10 flex items-center gap-2 transition-colors">
                            <Trash className="w-4 h-4" /> حذف
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              </div>
              
              <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2 relative z-10">{dept.name}</h3>
              <p className="text-sm text-slate-500 mb-6 h-10 line-clamp-2 relative z-10">{dept.description || 'قسم في نظام الدعم الفني لخدمة العملاء'}</p>
              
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
          ))}
          {!departments?.length && !isLoading && (
            <div className="col-span-full py-12 text-center bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700 flex flex-col items-center">
              <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="w-8 h-8 text-slate-400" />
              </div>
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300 mb-1">لا توجد أقسام بعد</h3>
              <p className="text-slate-500 mb-4 text-sm">قم بإنشاء قسمك الأول لتنظيم سير العمل</p>
              <button className="bg-primary text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-sm hover:bg-primary/90 transition-all">
                <Plus className="w-5 h-5" /> إنشاء قسم جديد
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
