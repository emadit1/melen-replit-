import { db } from "@workspace/db";
import { settings } from "@workspace/db";
import { eq } from "drizzle-orm";
import { calculateBusinessHoursSLA, type BusinessHoursConfig } from "./business-hours";

/**
 * يقرأ إعدادات SLA فقط (بدون بقية أعمدة settings) حتى لا يفشل الاستعلام
 * إذا كان جدول settings في PostgreSQL أقدم من مخطط Drizzle ويفتقد أعمدة لاحقة.
 */
export async function getSlaDeadlineForCompany(companyId: number, now: Date = new Date()): Promise<Date> {
  const fallbackHours = 24;
  try {
    const [row] = await db
      .select({
        sla_default_hours: settings.sla_default_hours,
        sla_business_hours_only: settings.sla_business_hours_only,
        business_hours_start: settings.business_hours_start,
        business_hours_end: settings.business_hours_end,
        business_days: settings.business_days,
      })
      .from(settings)
      .where(eq(settings.company_id, companyId));

    const slaHours = row?.sla_default_hours ?? fallbackHours;

    if (row?.sla_business_hours_only) {
      const bhConfig: BusinessHoursConfig = {
        start: row.business_hours_start || "09:00",
        end: row.business_hours_end || "17:00",
        days: row.business_days ? JSON.parse(row.business_days) : [0, 1, 2, 3, 4],
      };
      return calculateBusinessHoursSLA(now, slaHours, bhConfig);
    }

    return new Date(now.getTime() + slaHours * 60 * 60 * 1000);
  } catch (e) {
    console.warn(
      "[sla-settings] تعذّر قراءة إعدادات SLA من settings — استخدام SLA تقويمي 24 ساعة:",
      e instanceof Error ? e.message : e,
    );
    return new Date(now.getTime() + fallbackHours * 60 * 60 * 1000);
  }
}
