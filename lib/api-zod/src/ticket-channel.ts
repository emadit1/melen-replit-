/**
 * قيم قناة التذكرة — مصدر واحد لـ Zod ولا يُعاد توليده بـ Orval بدون هذا الملف.
 */
import * as zod from "zod";

export const ticketChannelSchema = zod.enum([
  "whatsapp",
  "telegram",
  "email",
  "phone",
  "social",
  "chat",
]);
