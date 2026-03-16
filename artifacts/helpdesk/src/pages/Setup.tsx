import React, { useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ArrowLeft, CheckCircle2, Building, User, Mail, Lock } from "lucide-react";
import { useLocation } from "wouter";

export default function Setup() {
  const [step, setStep] = useState(1);
  const [, setLocation] = useLocation();

  const handleNext = () => {
    if (step < 3) setStep(step + 1);
    else setLocation("/");
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0F172A] flex items-center justify-center p-4 font-sans text-slate-800 dark:text-slate-200" dir="rtl">
      <div className="w-full max-w-2xl bg-white dark:bg-[#1E293B] rounded-3xl shadow-xl overflow-hidden border border-slate-200 dark:border-slate-800">
        
        {/* Progress Bar */}
        <div className="flex">
          {[1, 2, 3].map((s) => (
            <div key={s} className={`h-1.5 flex-1 ${s <= step ? 'bg-primary' : 'bg-slate-100 dark:bg-slate-800'}`}></div>
          ))}
        </div>

        <div className="p-8 md:p-12">
          {step === 1 && (
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="space-y-8">
              <div className="text-center">
                <div className="w-16 h-16 bg-primary/10 rounded-2xl mx-auto flex items-center justify-center mb-6">
                  <Building className="w-8 h-8 text-primary" />
                </div>
                <h1 className="text-3xl font-black mb-2">إعداد المنشأة</h1>
                <p className="text-slate-500">لنبدأ بإعداد معلومات شركتك في النظام</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300">اسم الشركة</label>
                  <input type="text" className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 focus:ring-2 focus:ring-primary/20 outline-none" placeholder="مثال: شركة التقنية الحديثة" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300">نطاق العمل</label>
                  <select className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 focus:ring-2 focus:ring-primary/20 outline-none">
                    <option>تقنية المعلومات</option>
                    <option>التجارة الإلكترونية</option>
                    <option>الخدمات اللوجستية</option>
                    <option>أخرى</option>
                  </select>
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} className="space-y-8">
              <div className="text-center">
                <div className="w-16 h-16 bg-primary/10 rounded-2xl mx-auto flex items-center justify-center mb-6">
                  <User className="w-8 h-8 text-primary" />
                </div>
                <h1 className="text-3xl font-black mb-2">حساب المدير</h1>
                <p className="text-slate-500">إنشاء حساب المدير الأساسي للنظام</p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300">الاسم الكامل</label>
                  <input type="text" className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 focus:ring-2 focus:ring-primary/20 outline-none" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300">البريد الإلكتروني</label>
                  <div className="relative">
                    <Mail className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input type="email" dir="ltr" className="w-full text-left bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 ps-12 pe-4 focus:ring-2 focus:ring-primary/20 outline-none" />
                  </div>
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-slate-700 dark:text-slate-300">كلمة المرور</label>
                  <div className="relative">
                    <Lock className="absolute start-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                    <input type="password" dir="ltr" className="w-full text-left bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 ps-12 pe-4 focus:ring-2 focus:ring-primary/20 outline-none" />
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="space-y-8 text-center py-8">
              <div className="w-24 h-24 bg-emerald-100 dark:bg-emerald-500/20 rounded-full mx-auto flex items-center justify-center mb-6">
                <CheckCircle2 className="w-12 h-12 text-emerald-500" />
              </div>
              <h1 className="text-3xl font-black mb-2">اكتمل الإعداد!</h1>
              <p className="text-slate-500 max-w-md mx-auto">تم إعداد مساحة العمل الخاصة بك بنجاح، يمكنك الآن البدء في إدارة تذاكر الدعم الفني.</p>
            </motion.div>
          )}

          <div className="mt-12 flex items-center justify-between pt-6 border-t border-slate-100 dark:border-slate-800">
            {step > 1 && step < 3 ? (
              <button 
                onClick={() => setStep(step - 1)}
                className="px-6 py-3 font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors flex items-center gap-2"
              >
                <ArrowRight className="w-5 h-5" />
                السابق
              </button>
            ) : <div></div>}
            
            <button 
              onClick={handleNext}
              className="bg-primary text-white px-8 py-3 rounded-xl font-bold flex items-center gap-2 shadow-lg shadow-primary/20 hover:bg-primary/90 transition-all ms-auto"
            >
              {step === 3 ? "الدخول للوحة التحكم" : "التالي"}
              {step !== 3 && <ArrowLeft className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
