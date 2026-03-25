import { db, waMessages } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const DEMO_CONVERSATIONS = [
  {
    from_number: "966501234567",
    from_name: "أحمد المالكي",
    messages: [
      { body: "السلام عليكم، هل يمكنني الاستفسار عن طلبي رقم #1042؟", direction: "in" },
      { body: "وعليكم السلام، أهلاً بك! لحظات وأتحقق لك من حالة الطلب.", direction: "out" },
      { body: "تم التحقق - الطلب في مرحلة التوصيل وسيصلك خلال 24 ساعة.", direction: "out" },
      { body: "شكراً جزيلاً على المتابعة 🙏", direction: "in" },
    ],
  },
  {
    from_number: "966559876543",
    from_name: "فاطمة الغامدي",
    messages: [
      { body: "مرحباً، عندي مشكلة في عملية الدفع. يظهر خطأ عند إدخال بيانات البطاقة.", direction: "in" },
      { body: "أهلاً فاطمة، ممكن تعطيني رقم الطلب؟", direction: "out" },
      { body: "الطلب رقم #2087", direction: "in" },
    ],
  },
  {
    from_number: "966541112233",
    from_name: "خالد العتيبي",
    messages: [
      { body: "أبي أرجع منتج اشتريته قبل 3 أيام", direction: "in" },
      { body: "حياك الله خالد، سياسة الاسترجاع تسمح خلال 7 أيام. هل المنتج بحالته الأصلية؟", direction: "out" },
    ],
  },
  {
    from_number: "966507778899",
    from_name: "نورة الشمري",
    messages: [
      { body: "مساء الخير، هل عندكم توصيل لمنطقة القصيم؟", direction: "in" },
    ],
  },
  {
    from_number: "966533445566",
    from_name: "عبدالله الدوسري",
    messages: [
      { body: "طلبي وصل مكسور! المنتج غير صالح للاستخدام", direction: "in" },
      { body: "نعتذر جداً يا أستاذ عبدالله. سنرسل لك بديل فوراً. ممكن ترسل صورة للمنتج؟", direction: "out" },
      { body: "تفضل الصور", direction: "in" },
      { body: "تم استلام الصور. تم رفع طلب استبدال فوري وسيصلك خلال 48 ساعة.", direction: "out" },
      { body: "ممتاز شكراً لكم", direction: "in" },
    ],
  },
  {
    from_number: "966512223344",
    from_name: "سارة القحطاني",
    messages: [
      { body: "هل يوجد خصم على الطلبات فوق 500 ريال؟", direction: "in" },
      { body: "نعم! خصم 10% على الطلبات فوق 500 ريال باستخدام كود MELEN10", direction: "out" },
      { body: "رائع! شكراً 😍", direction: "in" },
    ],
  },
  {
    from_number: "966544556677",
    from_name: "محمد الحربي",
    messages: [
      { body: "السلام عليكم، وين أقدر أتابع شحنتي؟", direction: "in" },
    ],
  },
  {
    from_number: "966578899001",
    from_name: "ريم السبيعي",
    messages: [
      { body: "مرحبا، هل تقبلون الدفع عند الاستلام؟", direction: "in" },
      { body: "أهلاً ريم، نعم نقبل الدفع عند الاستلام لجميع المدن الرئيسية.", direction: "out" },
      { body: "وهل فيه رسوم إضافية؟", direction: "in" },
      { body: "لا، بدون أي رسوم إضافية 👍", direction: "out" },
    ],
  },
];

export async function seedWaMessages(companyId: number) {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(waMessages)
    .where(eq(waMessages.company_id, companyId));

  if (count > 0) {
    console.log(`[Seed] wa_messages already has data for company_id=${companyId}, skipping seed.`);
    return;
  }

  console.log(`[Seed] Inserting demo wa_messages for company_id=${companyId}...`);

  const now = Date.now();

  for (let ci = 0; ci < DEMO_CONVERSATIONS.length; ci++) {
    const conv = DEMO_CONVERSATIONS[ci];
    for (let mi = 0; mi < conv.messages.length; mi++) {
      const msg = conv.messages[mi];
      const ts = new Date(now - (DEMO_CONVERSATIONS.length - ci) * 3600_000 + mi * 60_000);

      await db.insert(waMessages).values({
        company_id: companyId,
        from_number: conv.from_number,
        from_name: msg.direction === "in" ? conv.from_name : null,
        body: msg.body,
        direction: msg.direction,
        conv_status: "open",
        is_read: msg.direction === "out",
        created_at: ts,
      });
    }
  }

  console.log(`[Seed] Inserted ${DEMO_CONVERSATIONS.reduce((s, c) => s + c.messages.length, 0)} demo messages.`);
}
