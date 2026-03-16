import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { settings } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateSettingsBody } from "@workspace/api-zod";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

function sanitizeSettings(row: any, userRole?: string) {
  const { wa_verify_token, wa_access_token, ...safe } = row;
  const result: Record<string, unknown> = {
    ...safe,
    wa_access_token_set: !!wa_access_token,
    business_days: safe.business_days ? JSON.parse(safe.business_days) : [0, 1, 2, 3, 4],
    updated_at: safe.updated_at.toISOString(),
  };

  if (userRole !== "admin") {
    delete result.wa_phone_number_id;
    delete result.wa_test_phone;
    delete result.wa_access_token_set;
  }

  return result;
}

router.get("/settings", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const userRole = req.user!.role;
    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));

    if (!row) {
      const [newSettings] = await db.insert(settings).values({ company_id: companyId }).returning();
      return res.json(sanitizeSettings(newSettings, userRole));
    }

    return res.json(sanitizeSettings(row, userRole));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/settings", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = req.body;

    const updateData: Record<string, unknown> = { updated_at: new Date() };
    if (body.brand_name !== undefined) updateData.brand_name = body.brand_name;
    if (body.brand_logo !== undefined) updateData.brand_logo = body.brand_logo;
    if (body.brand_color !== undefined) updateData.brand_color = body.brand_color;
    if (body.sla_default_hours !== undefined) updateData.sla_default_hours = body.sla_default_hours;
    if (body.business_hours_start !== undefined) updateData.business_hours_start = body.business_hours_start;
    if (body.business_hours_end !== undefined) updateData.business_hours_end = body.business_hours_end;
    if (body.business_days !== undefined) updateData.business_days = JSON.stringify(body.business_days);
    if (body.session_timeout_agent !== undefined) updateData.session_timeout_agent = body.session_timeout_agent;
    if (body.session_timeout_supervisor !== undefined) updateData.session_timeout_supervisor = body.session_timeout_supervisor;
    if (body.wa_phone_number_id !== undefined) updateData.wa_phone_number_id = body.wa_phone_number_id;
    if (body.wa_verify_token !== undefined) updateData.wa_verify_token = body.wa_verify_token;
    if (body.wa_access_token !== undefined) updateData.wa_access_token = body.wa_access_token;
    if (body.wa_test_phone !== undefined) updateData.wa_test_phone = body.wa_test_phone;

    const [updated] = await db
      .update(settings)
      .set(updateData)
      .where(eq(settings.company_id, companyId))
      .returning();

    if (!updated) return res.status(404).json({ message: "الإعدادات غير موجودة" });

    return res.json(sanitizeSettings(updated, "admin"));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
