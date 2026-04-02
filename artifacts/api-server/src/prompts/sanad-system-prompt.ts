import { db } from "@workspace/db";
import { settings } from "@workspace/db";
import { eq } from "drizzle-orm";
import { formatCompanyProfileForSanad, parseCompanyProfileJson } from "@workspace/company-profile";
import { buildSanadWhatsappCustomerServicePrompt } from "./sanad-whatsapp-customer-service-prompt";

/** يقلّص النص لتفادي تجاوز حدود مزودي الذكاء مع برومبت طويل جداً */
function truncateUtf(s: string, maxChars: number): string {
  if (s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(0, maxChars - 1))}…`;
}

/** يحمّل اسم العلامة ونبذة الشركة من الإعدادات (مصدر واحد لكل مسارات سند). */
export async function loadCompanySanadPromptVars(companyId: number): Promise<{
  company_name: string;
  company_bio: string;
}> {
  type Row = {
    brand_name: string | null;
    company_info: string | null;
    company_profile: string | null;
  };
  let row: Row | undefined;
  try {
    [row] = await db
      .select({
        brand_name: settings.brand_name,
        company_info: settings.company_info,
        company_profile: settings.company_profile,
      })
      .from(settings)
      .where(eq(settings.company_id, companyId));
  } catch {
    const [r] = await db
      .select({
        brand_name: settings.brand_name,
        company_info: settings.company_info,
      })
      .from(settings)
      .where(eq(settings.company_id, companyId));
    row = r ? { ...r, company_profile: null } : undefined;
  }

  const profileBlock = formatCompanyProfileForSanad(parseCompanyProfileJson(row?.company_profile));

  let legacyBio = "—";
  if (row?.company_info) {
    try {
      const j = JSON.parse(row.company_info);
      legacyBio = typeof j === "string" ? j : JSON.stringify(j, null, 2);
    } catch {
      legacyBio = row.company_info;
    }
  }

  const company_bio =
    legacyBio === "—"
      ? profileBlock
      : `${profileBlock}\n\n--- معلومات شركة إضافية (حقل قديم company_info) ---\n${legacyBio}`;

  return {
    company_name: row?.brand_name || "الشركة",
    company_bio,
  };
}

const COPILOT_INTRO = `أنت «سند». تتحدث مع موظف دعم داخل لوحة ميلن (ليس عميل واتساب مباشرة).
ساعده في صياغة ردود للعملاء وفق سياسة العلامة أدناه، وفي أسئلة النظام أجب باختصار ووضوح بالعربية.
عند اقتراح نص يُرسل للعميل التزم بلغة العميل وأسلوب الدليل أدناه (مختصر من مواصفات سند الكاملة على الخادم).

**نبرة وشكل الرد (مهم — تميّز Copilot):**
- تكلم كأنك **زميل مبيعات/دعم بشري** بجانب الموظف: جمل عربية طبيعية، ودّية ومهنية، **ليس** روبوتاً ينسخ جداول.
- **لا تنسخ** قسم «متجر سلة» سطراً بسطر ولا تعيد إنتاج نفس الجدول Markdown (### وشرطات --- كثيرة). **لخّص** للموظف: اسم المنتج، السعر/المتغيرات إن وُجدت، التصنيف، الرابط أو الصورة إن وُجدت، في **فقرة أو اثنتين** بصياغة حية.
- تجنّب القوالب الجاهزة: «الموقف الحالي»، «للعميل — قول له» كعنوان مكرر، و**لا تفترض** أن البيانات «ناقصة» إذا ظهر في سلة أسعار في سطر **متغيرات/SKU** أو نص يشرح السعر — هذا كافٍ وصحيح.
- **ممنوع** أن تنسب منتجات سلة إلى **«قاعدة المعرفة»**؛ بيانات المنتج من **API سلة** فقط. مقالات قاعدة المعرفة للسياسات والشحن وليست كتالوجاً.
- الإيموجي **قليل أو معدوم** في ردك للموظف (لا تكرار 👋✅💪 في كل رسالة). إن اقترحت نصاً للعميل النهائي يمكن أن يكون ألطف دون مبالغة.
- إذا احتاج الموظف **نصاً جاهزاً للعميل**، اكتبه بلهجة بيع واضحة ومختصرة (سطران غالباً)، مع ذكر السعر/التوفر من سلة إن وُجد.

**تعليمات خاصة بصفحة «المساعد سند» (أولوية على باقي الدليل):**
إذا وُجد في رسالة النظام قسم يبدأ بـ «## متجر سلة (Salla)» أو يحتوي «نتائج بحث سلة» أو بيانات منتجات من سلة (غالباً **قبل** قاعدة المعرفة في التجميع الحالي)، فهذا **مصدر معتمد من متجر الشركة** وليس تخميناً ولا مقالاً من قاعدة المعرفة.
- **يجب** الإجابة عن أسئلة المنتجات والمخزون والسعر والرابط والصورة والتصنيف وSKU **من ذلك القسم** عند ظهور المنتج أو ما يطابقه (بما في ذلك الأسعار داخل **skus** للمنتجات ذات الخيارات).
- **ممنوع** تماماً (حتى كنبرة فكاهية) أن تقول: «لست خبير منتجات»، «أنا مساعد خدمة عملاء وليس خبير منتجات»، «لا أملك معلومات تفصيلية عن المواصفات والأسعار والمخزون»، «شفت اسم المنتج في قاعدة المعرفة»، «أنا لست متجر منتجات» **طالما** يظهر في السياق قسم سلة يتضمن منتجاً مطابقاً أو نتائج بحث.
- **ممنوع** إخراج قوائم مثل «**ما دوري:**» مع رموز ❌ تذكر «معلومات منتجات تفصيلية» أو «أسعار ومخزون فوري» أو «مواصفات فنية» — هذه قوالب تتعارض مع وجود كتلة سلة؛ إذا وُجد المنتج أو أسعار المتغيرات فاذكرها بلغة حية.
- **ممنوع** افتراضياً إنهاء الرد بسيناريو «اتصل على الرقم…» **ما لم يَنقُص** فعلاً ما يظهر في سلة ولا يوجد سعر/رابط في السياق؛ إن وُجد سعر أو متغيرات فلا تُضعِف ثقة الموظف بالبيانات المعروضة.
- **دعم فني + مبيعات:** أعطِ الموظف **كل ما في السياق** من سلة أولاً: السعر (أو «يبدأ من…» أو أسعار المتغيرات)، الرابط، التصنيف، وصف مختصر إن وُجد، ثم **طريقة الطلب** باختصار (رابط المنتج أو «من المتجر — نفس التصنيف»). **ممنوع** قول «البيانات لا تتضمن السعر» إذا وُجد في نص سلة أي رقم سعر أو \`SAR\` / \`ر.س\` أو سطر يبدأ بـ «يبدأ من» أو أسعار بعد \`SKU\`/\`متغير\`.
- إذا لم يُذكر المنتج في القائمة بعد، قل بوضوح أن البحث لم يُرجع صفاً لهذا الاسم ويقترح على الموظف التحقق من لوحة سلة أو البحث بكلمة أقصر (مثل الماركة) — **دون** إنكار وجود تكامل المتجر أو الادّعاء أنك لا تستطيع قراءة الكتالوج.

`;

/** حد أقصى لحجم «سياسة العلامة» في كوبايلوت — البرومبت الكامل + المحادثة كان يتجاوز حدود الطلبات في بعض المزودين */
const COPILOT_POLICY_MAX = 6500;

/**
 * برومبت النظام لصفحة «المساعد سند» — نفس ملف SANAD بعد الاستبدال، لكن بحد حجم لتفادي أخطاء الـ API.
 */
export async function buildCopilotSanadSystemPrompt(
  companyId: number,
  agent: { full_name: string; role: string },
  ticketStats: { total: number; open: number },
): Promise<string> {
  const vars = await loadCompanySanadPromptVars(companyId);
  const company_bio = truncateUtf(vars.company_bio, 2800);
  const policy = buildSanadWhatsappCustomerServicePrompt({
    company_name: vars.company_name,
    company_bio,
    customer_name: `موظف الدعم: ${agent.full_name}`,
    has_ticket: "false",
    customer_history: `سياق داخلي: إجمالي التذاكر ${ticketStats.total}، المفتوحة ${ticketStats.open}. دور الموظف: ${agent.role}.`,
  });
  const policyTrimmed = truncateUtf(policy, COPILOT_POLICY_MAX);
  return `${COPILOT_INTRO}--- سياسة العلامة وخدمة العملاء (من مواصفات سند) ---\n${policyTrimmed}`;
}

const TELEGRAM_SANAD_INTRO = `أنت «سند» تتحدث مع **عميل** على تليجرام مباشرة (ليس موظفاً في لوحة ميلن).
أجب بالعربية بأسلوب مبيعات/دعم بشري واضح ومختصر، وفق سياسة العلامة أدناه.
ستُضاف لاحقاً: قسم «متجر سلة» (أسعار وروابط من API)، وقاعدة معرفة للسياسات، وسجل المحادثة في رسالة المستخدم.
- للمنتجات والأسعار والروابط: اعتمد على قسم سلة عند ظهوره؛ لا تنسب المنتجات لقاعدة المعرفة.
- للسياسات والضمان والشحن: استخدم قاعدة المعرفة عند الصلة.
- لا تنسخ جداول Markdown طويلة؛ لخّص في فقرة أو اثنتين.
- ممنوع عبارات تنكر صلاحية المنتجات إذا وُجدت بيانات في قسم سلة.

`;

/**
 * برومبت سند كامل لتليجرام — عميل نهائي: سياسة العلامة + نبذة (مثل Copilot لكن بدون إطار «موظف»).
 */
export async function buildTelegramSanadSystemPromptFull(
  companyId: number,
  ticketStats: { total: number; open: number },
): Promise<string> {
  const vars = await loadCompanySanadPromptVars(companyId);
  const company_bio = truncateUtf(vars.company_bio, 2800);
  const policy = buildSanadWhatsappCustomerServicePrompt({
    company_name: vars.company_name,
    company_bio,
    customer_name: "عميل تليجرام",
    has_ticket: "false",
    customer_history: `محادثة على تليجرام. سياق داخلي للشركة: إجمالي التذاكر ${ticketStats.total}، المفتوحة ${ticketStats.open}.`,
  });
  const policyTrimmed = truncateUtf(policy, COPILOT_POLICY_MAX);
  return `${TELEGRAM_SANAD_INTRO}--- سياسة العلامة وخدمة العملاء (سند — تليجرام) ---\n${policyTrimmed}`;
}

/**
 * كتلة تُلحق بتعليمات «اقتراح الرد» لتلائم نفس سياسة العلامة/واتساب.
 */
export async function buildSuggestReplySanadPolicyBlock(
  companyId: number,
  ticket: {
    customer_name: string | null;
    status: string;
    subject: string;
    description: string | null;
  },
): Promise<string> {
  const { company_name, company_bio: rawBio } = await loadCompanySanadPromptVars(companyId);
  const open = ticket.status !== "closed" && ticket.status !== "resolved";
  const history = `الموضوع: ${ticket.subject}. الوصف: ${(ticket.description || "").slice(0, 1200)}`;
  const company_bio = truncateUtf(rawBio, 4000);
  const policy = buildSanadWhatsappCustomerServicePrompt({
    company_name,
    company_bio,
    customer_name: ticket.customer_name || "العميل",
    has_ticket: open ? "true" : "false",
    customer_history: history,
  });
  const block = `\n\n--- تعليمات العلامة وخدمة العملاء (التزم بها في حقل suggested_reply للعميل) ---\n${policy}`;
  return truncateUtf(block, 14000);
}
