import React from "react";
import { motion } from "framer-motion";
import { Palette, Clock, Key, MessageSquare, Shield, Globe } from "lucide-react";

export default function Settings() {
  const tabs = [
    { id: "general", label: "إعدادات عامة", icon: Globe },
    { id: "brand", label: "هوية النظام", icon: Palette },
    { id: "hours", label: "ساعات العمل", icon: Clock },
    { id: "api", label: "مفاتيح API", icon: Key },
    { id: "canned", label: "ردود جاهزة", icon: MessageSquare },
    { id: "security", label: "الأمان والجلسات", icon: Shield },
  ];

  return (
    <div className="max-w-6xl mx-auto h-full flex flex-col md:flex-row gap-6">
      {/* Sidebar Settings Menu */}
      <div className="w-full md:w-64 shrink-0">
        <div className="mb-6">
          <h2 className="text-2xl font-black text-slate-800 dark:text-white">الإعدادات</h2>
          <p className="text-slate-500 text-sm mt-1 font-medium">تخصيص النظام حسب احتياجك</p>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm p-2 flex flex-row md:flex-col gap-1 overflow-x-auto">
          {tabs.map((tab, i) => (
            <button
              key={tab.id}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-bold whitespace-nowrap transition-colors ${
                i === 1 
                  ? "bg-primary/10 text-primary" 
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/50"
              }`}
            >
              <tab.icon className="w-5 h-5" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Settings Content */}
      <div className="flex-1 bg-white dark:bg-slate-800 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="p-6 md:p-8 border-b border-slate-100 dark:border-slate-700">
          <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-1">هوية النظام</h3>
          <p className="text-sm text-slate-500">قم بتخصيص مظهر النظام ليطابق علامتك التجارية</p>
        </div>

        <div className="p-6 md:p-8 space-y-8">
          {/* Logo Section */}
          <section className="space-y-4">
            <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">شعار الشركة</h4>
            <div className="flex items-center gap-6">
              <div className="w-24 h-24 rounded-2xl bg-slate-50 dark:bg-slate-900 border-2 border-dashed border-slate-200 dark:border-slate-700 flex items-center justify-center">
                <span className="text-3xl font-black text-primary">م</span>
              </div>
              <div className="space-y-2">
                <div className="flex gap-2">
                  <button className="bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-slate-50 transition-colors shadow-sm">
                    تغيير الشعار
                  </button>
                  <button className="text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 px-4 py-2 rounded-lg text-sm font-bold transition-colors">
                    إزالة
                  </button>
                </div>
                <p className="text-xs text-slate-500">يُفضل استخدام صورة بخلفية شفافة بصيغة PNG أو SVG بحجم 512x512 بكسل.</p>
              </div>
            </div>
          </section>

          {/* Color Section */}
          <section className="space-y-4">
            <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">اللون الرئيسي</h4>
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-primary shadow-lg shadow-primary/30 border-2 border-white dark:border-slate-800"></div>
              <div className="flex gap-2">
                {['#2563EB', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899', '#E85C36'].map(color => (
                  <button 
                    key={color} 
                    className="w-8 h-8 rounded-full border-2 border-transparent hover:scale-110 transition-transform"
                    style={{ backgroundColor: color }}
                  ></button>
                ))}
              </div>
            </div>
          </section>

          {/* Brand Name */}
          <section className="space-y-4 max-w-md">
            <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">اسم الشركة / النظام</h4>
            <input 
              type="text" 
              defaultValue="ميلين لخدمة العملاء" 
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none transition-all text-slate-800 dark:text-white font-medium"
            />
          </section>
        </div>

        <div className="p-6 border-t border-slate-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-3">
          <button className="px-6 py-2.5 rounded-xl font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors">
            إلغاء
          </button>
          <button className="bg-primary text-white px-6 py-2.5 rounded-xl font-bold shadow-lg shadow-primary/20 hover:bg-primary/90 hover:-translate-y-0.5 transition-all">
            حفظ التغييرات
          </button>
        </div>
      </div>
    </div>
  );
}
