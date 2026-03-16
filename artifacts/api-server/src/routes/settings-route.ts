import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { settings } from "@workspace/db";
import { eq } from "drizzle-orm";
import { UpdateSettingsBody } from "@workspace/api-zod";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

router.get("/settings", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));

    if (!row) {
      const [newSettings] = await db.insert(settings).values({ company_id: companyId }).returning();
      return res.json({
        ...newSettings,
        business_days: newSettings.business_days ? JSON.parse(newSettings.business_days) : [0, 1, 2, 3, 4],
        updated_at: newSettings.updated_at.toISOString(),
      });
    }

    res.json({
      ...row,
      business_days: row.business_days ? JSON.parse(row.business_days) : [0, 1, 2, 3, 4],
      updated_at: row.updated_at.toISOString(),
    });
  } catch (e: any) {
    res.status(500).json({ message: e.message });
  }
});

router.patch("/settings", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = req.body;

    const updateData: any = { updated_at: new Date() };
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

    const [updated] = await db
      .update(settings)
      .set(updateData)
      .where(eq(settings.company_id, companyId))
      .returning();

    if (!updated) return res.status(404).json({ message: "الإعدادات غير موجودة" });

    res.json({
      ...updated,
      business_days: updated.business_days ? JSON.parse(updated.business_days) : [0, 1, 2, 3, 4],
      updated_at: updated.updated_at.toISOString(),
    });
  } catch (e: any) {
    res.status(500).json({ message: e.message });
  }
});

export default router;
