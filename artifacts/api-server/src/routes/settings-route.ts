import { randomBytes } from "crypto";
import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { settings, companies } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { parseCompanyProfileJson } from "@workspace/company-profile";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

function isPlaceholderSallaToken(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const s = value.trim();
  if (!s) return true;
  if (s === "••••••••" || s === "********" || s === "************") return true;
  if (/^[\u2022•*‧]+$/.test(s) && s.length < 64) return true;
  return false;
}

function sanitizeSettings(row: any, userRole?: string) {
  const {
    wa_verify_token,
    wa_access_token,
    email_imap_password,
    email_smtp_password,
    salla_token,
    salla_refresh_token,
    telegram_bot_token,
    ...safe
  } = row;
  const result: Record<string, unknown> = {
    ...safe,
    wa_access_token_set: !!wa_access_token,
    business_days: safe.business_days ? JSON.parse(safe.business_days) : [0, 1, 2, 3, 4],
    updated_at: safe.updated_at.toISOString(),
    has_imap_password: !!email_imap_password,
    has_smtp_password: !!email_smtp_password,
    salla_token_set: !!(salla_token && String(salla_token).trim()),
    telegram_bot_token_set: !!(telegram_bot_token && String(telegram_bot_token).trim()),
    company_profile: parseCompanyProfileJson(safe.company_profile as string | null | undefined),
  };

  if (userRole !== "admin") {
    delete result.wa_phone_number_id;
    delete result.wa_test_phone;
    delete result.wa_access_token_set;
    delete result.telegram_webhook_secret;
    delete result.telegram_test_chat_id;
    delete result.email_imap_host;
    delete result.email_imap_port;
    delete result.email_imap_user;
    delete result.email_smtp_host;
    delete result.email_smtp_port;
    delete result.email_smtp_user;
    delete result.email_enabled;
    delete result.has_imap_password;
    delete result.has_smtp_password;
    delete result.google_place_id;
    /* salla_token_set يبقى لجميع الأدوار — قيمة منطقية فقط، لا يكشف السر */
  }

  return result;
}

async function ensureSettingsCompanyProfileColumn(): Promise<void> {
  await db.execute(sql`ALTER TABLE settings ADD COLUMN IF NOT EXISTS company_profile text`);
}

async function ensureSettingsTelegramSanadColumn(): Promise<void> {
  await db.execute(
    sql`ALTER TABLE settings ADD COLUMN IF NOT EXISTS telegram_sanad_auto_reply boolean DEFAULT false`,
  );
}

router.get("/settings", authMiddleware, async (req, res) => {
  try {
    await ensureSettingsCompanyProfileColumn();
    await ensureSettingsTelegramSanadColumn();
    const companyId = req.user!.company_id;
    const userRole = req.user!.role;
    const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
    const [company] = await db.select({ slug: companies.slug, name: companies.name }).from(companies).where(eq(companies.id, companyId));

    if (!row) {
      const [newSettings] = await db.insert(settings).values({ company_id: companyId }).returning();
      return res.json({ ...sanitizeSettings(newSettings, userRole), company_slug: company?.slug, company_name: company?.name });
    }

    return res.json({ ...sanitizeSettings(row, userRole), company_slug: company?.slug, company_name: company?.name });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/settings", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    await ensureSettingsCompanyProfileColumn();
    await ensureSettingsTelegramSanadColumn();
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
    if (body.sla_business_hours_only !== undefined) updateData.sla_business_hours_only = body.sla_business_hours_only;
    if (body.email_imap_host !== undefined) updateData.email_imap_host = body.email_imap_host;
    if (body.email_imap_port !== undefined) updateData.email_imap_port = body.email_imap_port;
    if (body.email_imap_user !== undefined) updateData.email_imap_user = body.email_imap_user;
    if (body.email_imap_password !== undefined) updateData.email_imap_password = body.email_imap_password;
    if (body.email_imap_tls !== undefined) updateData.email_imap_tls = body.email_imap_tls;
    if (body.email_smtp_host !== undefined) updateData.email_smtp_host = body.email_smtp_host;
    if (body.email_smtp_port !== undefined) updateData.email_smtp_port = body.email_smtp_port;
    if (body.email_smtp_user !== undefined) updateData.email_smtp_user = body.email_smtp_user;
    if (body.email_smtp_password !== undefined) updateData.email_smtp_password = body.email_smtp_password;
    if (body.email_enabled !== undefined) updateData.email_enabled = body.email_enabled;
    if (body.google_place_id !== undefined) updateData.google_place_id = body.google_place_id;
    if (body.salla_token !== undefined) {
      if (body.salla_token === "" || body.salla_token === null) {
        updateData.salla_token = null;
        updateData.salla_refresh_token = null;
      } else if (!isPlaceholderSallaToken(body.salla_token)) {
        updateData.salla_token = body.salla_token;
      }
    }
    if (body.telegram_bot_token !== undefined) {
      if (body.telegram_bot_token === "" || body.telegram_bot_token === null) {
        updateData.telegram_bot_token = null;
        updateData.telegram_webhook_secret = null;
        updateData.telegram_bot_username = null;
      } else if (!isPlaceholderSallaToken(body.telegram_bot_token)) {
        updateData.telegram_bot_token = body.telegram_bot_token;
      }
    }
    if (body.telegram_bot_username !== undefined) {
      const u = body.telegram_bot_username === "" || body.telegram_bot_username === null ? null : String(body.telegram_bot_username).trim();
      updateData.telegram_bot_username = u ? u.replace(/^@+/, "") : null;
    }
    if (body.telegram_test_chat_id !== undefined) {
      updateData.telegram_test_chat_id = body.telegram_test_chat_id === "" || body.telegram_test_chat_id === null ? null : String(body.telegram_test_chat_id);
    }
    if (body.telegram_sanad_auto_reply !== undefined) {
      updateData.telegram_sanad_auto_reply = Boolean(body.telegram_sanad_auto_reply);
    }
    if (body.company_info !== undefined) updateData.company_info = typeof body.company_info === "string" ? body.company_info : JSON.stringify(body.company_info);
    if (body.company_profile !== undefined) {
      updateData.company_profile =
        typeof body.company_profile === "string"
          ? body.company_profile
          : JSON.stringify(body.company_profile);
    }

    const [existingBefore] = await db.select().from(settings).where(eq(settings.company_id, companyId));
    if (
      updateData.telegram_bot_token &&
      typeof updateData.telegram_bot_token === "string" &&
      String(updateData.telegram_bot_token).trim() &&
      !existingBefore?.telegram_webhook_secret
    ) {
      updateData.telegram_webhook_secret = randomBytes(24).toString("hex");
    }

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
