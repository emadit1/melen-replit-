/**
 * ملف الشركة — نفس البنية للواجهة والخادم وسند.
 */

export type SocialLinks = {
  facebook?: string;
  instagram?: string;
  twitter?: string;
  tiktok?: string;
  snapchat?: string;
  linkedin?: string;
  youtube?: string;
};

export type CustomProfileField = {
  /** معرف ثابت للصف */
  id: string;
  /** اسم يظهر في الواجهة */
  label: string;
  /** مفتاح إنجليزي قصير (للمرجعية) */
  key: string;
  /** نص يقرأه سند للإجابة عن أسئلة العملاء في هذا الموضوع */
  content: string;
};

export type CompanyProfileData = {
  overview: string;
  branches: string;
  website_url: string;
  location: string;
  social: SocialLinks;
  additional_info: string;
  payment_methods: string;
  return_exchange_policy: string;
  custom_fields: CustomProfileField[];
};

const EMPTY_SOCIAL: SocialLinks = {};

export function emptyCompanyProfile(): CompanyProfileData {
  return {
    overview: "",
    branches: "",
    website_url: "",
    location: "",
    social: { ...EMPTY_SOCIAL },
    additional_info: "",
    payment_methods: "",
    return_exchange_policy: "",
    custom_fields: [],
  };
}

/** قيم افتراضية مناسبة لـ «ميلن» — يمكن تعديلها من الإعدادات */
export function defaultMelenCompanyProfile(): CompanyProfileData {
  return {
    overview:
      "ميلن (Melen) منصة سعودية لإدارة خدمة العملاء ومراكز الاتصال عبر قنوات متعددة (واتساب، تليجرام، البريد، الويب). تساعد الفرق على تنظيم التذاكر، صندوق الوارد، والأتمتة مع الحفاظ على تجربة موحّدة للعلامة.",
    branches:
      "المركز الرئيسي: المملكة العربية السعودية — للتواصل والزيارات يُرجى التنسيق عبر القنوات الرسمية المذكورة أدناه.",
    website_url: "https://melen.app",
    location: "المملكة العربية السعودية",
    social: {
      instagram: "",
      twitter: "",
      tiktok: "",
      snapchat: "",
      linkedin: "",
      youtube: "",
      facebook: "",
    },
    additional_info:
      "ساعات الاستجابة الافتراضية للتذاكر وفق إعدادات SLA في النظام. للطوارئ التشغيلية يُفضّل فتح تذكرة أو التواصل عبر القناة الرسمية المعتمدة للشركة.",
    payment_methods:
      "وسائل الدفع تعتمد على ما تعلنه شركتكم في المتجر أو العقود. إن وُجد تكامل (مثل سلة)، يُستوى على بيانات الطلب المعروضة في ميلن؛ وإلا يُوجّه العميل لفريق المحاسبة أو السياسة المعتمدة لديكم.",
    return_exchange_policy:
      "سياسة الاسترجاع والاستبدال تتبع الشروط المعتمدة لدى شركتكم وما يظهر في فاتورة الطلب أو المتجر المربوط. عند عدم توفر تفاصيل في النظام، لا تُعدّ وعوداً إضافية — صعّد عبر تذكرة أو القناة الرسمية.",
    custom_fields: [],
  };
}

function mergeSocial(partial: unknown): SocialLinks {
  if (!partial || typeof partial !== "object") return { ...EMPTY_SOCIAL };
  const s = partial as Record<string, unknown>;
  const keys = ["facebook", "instagram", "twitter", "tiktok", "snapchat", "linkedin", "youtube"] as const;
  const out: SocialLinks = {};
  for (const k of keys) {
    const v = s[k];
    if (typeof v === "string" && v.trim()) out[k] = v.trim();
  }
  return out;
}

function mergeCustomFields(raw: unknown): CustomProfileField[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomProfileField[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const id = typeof o.id === "string" && o.id.trim() ? o.id.trim() : cryptoRandomId();
    const label = typeof o.label === "string" ? o.label : "";
    const key = typeof o.key === "string" ? o.key.replace(/\s+/g, "_").slice(0, 64) : "";
    const content = typeof o.content === "string" ? o.content : "";
    if (!label.trim() && !content.trim()) continue;
    out.push({ id, label: label.trim() || key || "حقل", key: key || `field_${id.slice(0, 8)}`, content });
  }
  return out;
}

function cryptoRandomId(): string {
  if (typeof globalThis.crypto !== "undefined" && "randomUUID" in globalThis.crypto) {
    return globalThis.crypto.randomUUID();
  }
  return `cf_${Date.now()}_${Math.random().toString(36).slice(2, 11)}`;
}

export function parseCompanyProfileJson(raw: string | null | undefined): CompanyProfileData {
  const base = defaultMelenCompanyProfile();
  if (!raw || !String(raw).trim()) return base;
  try {
    const j = JSON.parse(raw) as Record<string, unknown>;
    return {
      overview: typeof j.overview === "string" ? j.overview : base.overview,
      branches: typeof j.branches === "string" ? j.branches : base.branches,
      website_url: typeof j.website_url === "string" ? j.website_url : base.website_url,
      location: typeof j.location === "string" ? j.location : base.location,
      social: { ...base.social, ...mergeSocial(j.social) },
      additional_info: typeof j.additional_info === "string" ? j.additional_info : base.additional_info,
      payment_methods: typeof j.payment_methods === "string" ? j.payment_methods : base.payment_methods,
      return_exchange_policy:
        typeof j.return_exchange_policy === "string" ? j.return_exchange_policy : base.return_exchange_policy,
      custom_fields: Array.isArray(j.custom_fields) ? mergeCustomFields(j.custom_fields) : base.custom_fields,
    };
  } catch {
    return base;
  }
}

export function normalizeCompanyProfilePartial(partial: unknown): CompanyProfileData {
  const cur = emptyCompanyProfile();
  if (!partial || typeof partial !== "object") return cur;
  const j = partial as Record<string, unknown>;
  if (typeof j.overview === "string") cur.overview = j.overview;
  if (typeof j.branches === "string") cur.branches = j.branches;
  if (typeof j.website_url === "string") cur.website_url = j.website_url;
  if (typeof j.location === "string") cur.location = j.location;
  if (j.social && typeof j.social === "object") cur.social = { ...cur.social, ...mergeSocial(j.social) };
  if (typeof j.additional_info === "string") cur.additional_info = j.additional_info;
  if (typeof j.payment_methods === "string") cur.payment_methods = j.payment_methods;
  if (typeof j.return_exchange_policy === "string") cur.return_exchange_policy = j.return_exchange_policy;
  if (Array.isArray(j.custom_fields)) cur.custom_fields = mergeCustomFields(j.custom_fields);
  return cur;
}

/** نص واحد يُحقن في company_bio لسند */
export function formatCompanyProfileForSanad(p: CompanyProfileData): string {
  const lines: string[] = ["=== ملف الشركة (Company profile) ==="];
  lines.push(`نبذة: ${p.overview || "—"}`);
  lines.push(`الفروع / الفروع والتوزيع: ${p.branches || "—"}`);
  lines.push(`الموقع الإلكتروني: ${p.website_url || "—"}`);
  lines.push(`العنوان / الموقع الجغرافي: ${p.location || "—"}`);
  const s = p.social || {};
  lines.push(
    `وسائل التواصل: فيسبوك ${s.facebook || "—"} | إنستغرام ${s.instagram || "—"} | X ${s.twitter || "—"} | تيك توك ${s.tiktok || "—"} | سناب ${s.snapchat || "—"} | لينكدإن ${s.linkedin || "—"} | يوتيوب ${s.youtube || "—"}`,
  );
  lines.push(`معلومات إضافية: ${p.additional_info || "—"}`);
  lines.push(`وسائل الدفع: ${p.payment_methods || "—"}`);
  lines.push(`سياسة الاسترجاع والاستبدال: ${p.return_exchange_policy || "—"}`);
  if (p.custom_fields?.length) {
    lines.push("--- حقول مخصصة (استخدمها للإجابة عند السؤال عنها فقط) ---");
    for (const f of p.custom_fields) {
      lines.push(`[${f.label} (${f.key})]: ${f.content || "—"}`);
    }
  }
  lines.push("=== نهاية ملف الشركة ===");
  return lines.join("\n");
}
