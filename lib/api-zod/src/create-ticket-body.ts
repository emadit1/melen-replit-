/**
 * مخطط إنشاء التذكرة — ملف يدوي (ليس من Orval فقط) لضمان قبول channel: telegram دائماً.
 */
import * as zod from "zod";

export const CreateTicketBody = zod.object({
  subject: zod.string(),
  customer_name: zod.string(),
  customer_phone: zod.string().optional(),
  customer_email: zod.string().optional(),
  order_number: zod.string().optional(),
  category: zod.string().optional(),
  channel: zod.enum(["whatsapp", "telegram", "email", "phone", "social", "chat"]),
  priority: zod.enum(["low", "normal", "high", "urgent"]),
  status: zod
    .enum(["open", "progress", "waiting", "closed", "resolved"])
    .optional(),
  department_id: zod.number().optional(),
  assigned_to: zod.number().optional(),
  description: zod.string().optional(),
  tags: zod.array(zod.string()).optional(),
});
