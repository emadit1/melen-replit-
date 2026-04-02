import React from "react";
import { Plus } from "lucide-react";
import {
  defaultMelenCompanyProfile,
  type CompanyProfileData,
  type CustomProfileField,
} from "@workspace/company-profile";

type Props = {
  companyProfile: CompanyProfileData;
  setCompanyProfile: React.Dispatch<React.SetStateAction<CompanyProfileData>>;
  /** إظهار زر استعادة القيم الافتراضية (ميلن) — يُستخدم في الإعدادات فقط */
  showMelenDefaultsReset?: boolean;
};

/**
 * محتوى حقول «ملف الشركة» (نبذة، سوشال، سياسات، حقول مخصصة) — مشترك بين الإعدادات وقاعدة المعرفة.
 */
export function CompanyProfileFormSection({
  companyProfile,
  setCompanyProfile,
  showMelenDefaultsReset = false,
}: Props) {
  return (
    <section className="space-y-8 max-w-3xl">
      <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
        يُحمَّل هذا المحتوى في برومبت <strong>سند</strong> لمساعدة العملاء والموظفين بدقة. الحقول المخصصة تسمح بإضافة
        معلومات (مثل سياسة معيّنة أو منتج) باسم تختاره، فيرجعها سند عند السؤال عنها.
      </p>

      <div className="space-y-3">
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400">نبذة عن الشركة</label>
        <textarea
          rows={4}
          value={companyProfile.overview}
          onChange={(e) => setCompanyProfile((p) => ({ ...p, overview: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none resize-y min-h-[100px] text-slate-800 dark:text-white"
          placeholder="من نحن، ماذا نقدّم…"
        />
      </div>

      <div className="space-y-3">
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400">فروع الشركة</label>
        <textarea
          rows={4}
          value={companyProfile.branches}
          onChange={(e) => setCompanyProfile((p) => ({ ...p, branches: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none resize-y text-slate-800 dark:text-white"
          placeholder="عناوين الفروع، أوقات، أرقام…"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <label className="block text-sm font-bold text-slate-600 dark:text-slate-400">الموقع الإلكتروني</label>
          <input
            type="url"
            dir="ltr"
            value={companyProfile.website_url}
            onChange={(e) => setCompanyProfile((p) => ({ ...p, website_url: e.target.value }))}
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm font-mono"
            placeholder="https://"
          />
        </div>
        <div className="space-y-2">
          <label className="block text-sm font-bold text-slate-600 dark:text-slate-400">الموقع / العنوان</label>
          <input
            type="text"
            value={companyProfile.location}
            onChange={(e) => setCompanyProfile((p) => ({ ...p, location: e.target.value }))}
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-2.5 px-4 text-sm"
            placeholder="المدينة، الحي، رابط خرائط…"
          />
        </div>
      </div>

      <div className="space-y-3">
        <h4 className="font-bold text-slate-700 dark:text-slate-300 text-sm">السوشيال ميديا</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              ["facebook", "Facebook"],
              ["instagram", "Instagram"],
              ["twitter", "X (Twitter)"],
              ["tiktok", "TikTok"],
              ["snapchat", "Snapchat"],
              ["linkedin", "LinkedIn"],
              ["youtube", "YouTube"],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1">
              <label className="text-xs font-bold text-slate-500">{label}</label>
              <input
                type="url"
                dir="ltr"
                value={companyProfile.social[key] || ""}
                onChange={(e) =>
                  setCompanyProfile((p) => ({
                    ...p,
                    social: { ...p.social, [key]: e.target.value },
                  }))
                }
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-xs font-mono"
                placeholder="https://"
              />
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400">معلومات إضافية عن الشركة</label>
        <textarea
          rows={3}
          value={companyProfile.additional_info}
          onChange={(e) => setCompanyProfile((p) => ({ ...p, additional_info: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none resize-y text-slate-800 dark:text-white"
        />
      </div>

      <div className="space-y-3">
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400">وسائل الدفع</label>
        <textarea
          rows={3}
          value={companyProfile.payment_methods}
          onChange={(e) => setCompanyProfile((p) => ({ ...p, payment_methods: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none resize-y text-slate-800 dark:text-white"
          placeholder="مدى، فيزا، تحويل، عند الاستلام…"
        />
      </div>

      <div className="space-y-3">
        <label className="block text-sm font-bold text-slate-600 dark:text-slate-400">سياسة الاسترجاع والاستبدال</label>
        <textarea
          rows={4}
          value={companyProfile.return_exchange_policy}
          onChange={(e) => setCompanyProfile((p) => ({ ...p, return_exchange_policy: e.target.value }))}
          className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl py-3 px-4 text-sm focus:ring-2 focus:ring-primary/20 outline-none resize-y text-slate-800 dark:text-white"
        />
      </div>

      <div className="border border-dashed border-primary/30 rounded-2xl p-5 space-y-4 bg-primary/5 dark:bg-primary/10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-bold text-slate-800 dark:text-white text-sm">حقول مخصصة (للسند)</h4>
            <p className="text-xs text-slate-500 mt-1">
              أضف حقلًا باسم واضح واملأ المحتوى — سند يستخدمه للإجابة عندما يسأل العميل في هذا الموضوع.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const id =
                typeof crypto !== "undefined" && crypto.randomUUID
                  ? crypto.randomUUID()
                  : `cf_${Date.now()}`;
              setCompanyProfile((p) => ({
                ...p,
                custom_fields: [...p.custom_fields, { id, label: "", key: "", content: "" }],
              }));
            }}
            className="flex items-center gap-1.5 bg-primary text-white px-4 py-2 rounded-xl text-xs font-bold shadow-sm hover:bg-primary/90"
          >
            <Plus className="w-4 h-4" />
            إضافة حقل
          </button>
        </div>

        {companyProfile.custom_fields.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-4">لا توجد حقول بعد. اضغط «إضافة حقل».</p>
        ) : (
          <div className="space-y-4">
            {companyProfile.custom_fields.map((field: CustomProfileField, idx: number) => (
              <div
                key={field.id}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 space-y-3"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-500 mb-1 block">اسم الحقل (للعرض)</label>
                    <input
                      type="text"
                      value={field.label}
                      onChange={(e) => {
                        const label = e.target.value;
                        setCompanyProfile((p) => ({
                          ...p,
                          custom_fields: p.custom_fields.map((f, i) => (i === idx ? { ...f, label } : f)),
                        }));
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-sm"
                      placeholder="مثال: سياسة الشحن للمناطق البعيدة"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-500 mb-1 block">المفتاح (إنجليزي، اختياري)</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={field.key}
                      onChange={(e) => {
                        const key = e.target.value.replace(/\s+/g, "_").slice(0, 64);
                        setCompanyProfile((p) => ({
                          ...p,
                          custom_fields: p.custom_fields.map((f, i) => (i === idx ? { ...f, key } : f)),
                        }));
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-sm font-mono"
                      placeholder="shipping_remote_policy"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-500 mb-1 block">ما يقرأه سند للإجابة</label>
                  <textarea
                    rows={3}
                    value={field.content}
                    onChange={(e) => {
                      const content = e.target.value;
                      setCompanyProfile((p) => ({
                        ...p,
                        custom_fields: p.custom_fields.map((f, i) => (i === idx ? { ...f, content } : f)),
                      }));
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg py-2 px-3 text-sm resize-y min-h-[72px]"
                    placeholder="النص أو النقاط التي يجب أن يعتمد عليها سند…"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      setCompanyProfile((p) => ({
                        ...p,
                        custom_fields: p.custom_fields.filter((_, i) => i !== idx),
                      }))
                    }
                    className="text-xs font-bold text-red-600 hover:underline"
                  >
                    حذف الحقل
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {showMelenDefaultsReset && (
        <button
          type="button"
          onClick={() => setCompanyProfile(defaultMelenCompanyProfile())}
          className="text-xs font-bold text-slate-500 hover:text-primary underline"
        >
          استعادة القيم الافتراضية لميلن (تجريبي)
        </button>
      )}
    </section>
  );
}
