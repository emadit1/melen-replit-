import { Router } from "express";
import crypto from "crypto";
import dns from "dns/promises";
import net from "net";
import { db } from "@workspace/db";
import { webhookConfigs, apiKeys } from "@workspace/db";
import { eq, and, sql, desc } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";

const router = Router();

router.get("/webhooks", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const hooks = await db.select().from(webhookConfigs)
      .where(eq(webhookConfigs.company_id, companyId))
      .orderBy(desc(webhookConfigs.created_at));
    return res.json({ webhooks: hooks });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/webhooks", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { name, url, events, secret } = req.body;

    if (!name || !url) {
      return res.status(400).json({ message: "الاسم والرابط مطلوبان" });
    }

    const validEvents = [
      "ticket.created", "ticket.updated", "ticket.closed", "ticket.assigned",
      "note.created", "message.received", "message.sent"
    ];

    const requestedEvents = (events || validEvents).filter((e: string) => validEvents.includes(e));
    if (requestedEvents.length === 0) {
      return res.status(400).json({ message: "يجب تحديد حدث واحد على الأقل" });
    }

    const [created] = await db.insert(webhookConfigs).values({
      company_id: companyId,
      name,
      url,
      secret: secret || crypto.randomBytes(32).toString("hex"),
      events: requestedEvents,
      enabled: true,
    }).returning();

    return res.status(201).json(created);
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/webhooks/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = parseInt(req.params.id as string);

    const [existing] = await db.select().from(webhookConfigs)
      .where(and(eq(webhookConfigs.id, id), eq(webhookConfigs.company_id, companyId)));

    if (!existing) return res.status(404).json({ message: "Webhook غير موجود" });

    const updates: any = { updated_at: new Date() };
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.url !== undefined) updates.url = req.body.url;
    if (req.body.events !== undefined) updates.events = req.body.events;
    if (req.body.enabled !== undefined) updates.enabled = req.body.enabled;
    if (req.body.secret !== undefined) updates.secret = req.body.secret;

    const [updated] = await db.update(webhookConfigs).set(updates)
      .where(eq(webhookConfigs.id, id)).returning();

    return res.json(updated);
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.delete("/webhooks/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = parseInt(req.params.id as string);

    const [existing] = await db.select().from(webhookConfigs)
      .where(and(eq(webhookConfigs.id, id), eq(webhookConfigs.company_id, companyId)));

    if (!existing) return res.status(404).json({ message: "Webhook غير موجود" });

    await db.delete(webhookConfigs).where(eq(webhookConfigs.id, id));
    return res.json({ message: "تم حذف Webhook" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/api-keys", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const keys = await db.select({
      id: apiKeys.id,
      name: apiKeys.name,
      key_prefix: apiKeys.key_prefix,
      permissions: apiKeys.permissions,
      last_used_at: apiKeys.last_used_at,
      expires_at: apiKeys.expires_at,
      enabled: apiKeys.enabled,
      created_at: apiKeys.created_at,
    }).from(apiKeys)
      .where(eq(apiKeys.company_id, companyId))
      .orderBy(desc(apiKeys.created_at));

    return res.json({ api_keys: keys });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/api-keys", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { name, permissions, expires_at } = req.body;

    if (!name) {
      return res.status(400).json({ message: "اسم المفتاح مطلوب" });
    }

    const rawKey = `mk_${crypto.randomBytes(32).toString("hex")}`;
    const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");
    const keyPrefix = rawKey.substring(0, 10);

    const validPerms = ["tickets:read", "tickets:write", "notes:read", "notes:write", "departments:read", "users:read"];
    const requestedPerms = permissions || validPerms;

    const [created] = await db.insert(apiKeys).values({
      company_id: companyId,
      name,
      key_hash: keyHash,
      key_prefix: keyPrefix,
      permissions: requestedPerms,
      expires_at: expires_at ? new Date(expires_at) : null,
      enabled: true,
      created_by: req.user!.id,
    }).returning();

    return res.status(201).json({
      ...created,
      key: rawKey,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.delete("/api-keys/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = parseInt(req.params.id as string);

    const [existing] = await db.select().from(apiKeys)
      .where(and(eq(apiKeys.id, id), eq(apiKeys.company_id, companyId)));

    if (!existing) return res.status(404).json({ message: "المفتاح غير موجود" });

    await db.delete(apiKeys).where(eq(apiKeys.id, id));
    return res.json({ message: "تم حذف المفتاح" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

function isPrivateIP(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 127) return true;
    if (parts[0] === 10) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === "::1" || lower === "::") return true;
    if (lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) return true;
    if (lower.startsWith("::ffff:")) {
      const v4 = lower.slice(7);
      if (net.isIPv4(v4)) return isPrivateIP(v4);
    }
    return false;
  }
  return true;
}

async function isUrlSafe(urlStr: string): Promise<boolean> {
  try {
    const parsed = new URL(urlStr);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();

    const blockedHosts = [
      "localhost", "metadata.google.internal", "metadata.google.com",
    ];
    if (blockedHosts.includes(host)) return false;
    if (host.endsWith(".local") || host.endsWith(".internal")) return false;

    if (net.isIP(host)) {
      return !isPrivateIP(host);
    }

    try {
      const addresses = await dns.resolve4(host);
      for (const addr of addresses) {
        if (isPrivateIP(addr)) return false;
      }
    } catch {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

export async function dispatchWebhook(companyId: number, event: string, payload: any) {
  try {
    const hooks = await db.select().from(webhookConfigs)
      .where(and(eq(webhookConfigs.company_id, companyId), eq(webhookConfigs.enabled, true)));

    for (const hook of hooks) {
      const events = hook.events as string[];
      if (!events.includes(event)) continue;

      if (!(await isUrlSafe(hook.url))) {
        console.warn(`[Webhook] Blocked unsafe URL: ${hook.url}`);
        continue;
      }

      const body = JSON.stringify({ event, timestamp: new Date().toISOString(), data: payload });
      const signature = crypto.createHmac("sha256", hook.secret || "").update(body).digest("hex");

      try {
        await fetch(hook.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Webhook-Signature": signature,
            "X-Webhook-Event": event,
          },
          body,
          signal: AbortSignal.timeout(10000),
        });

        await db.update(webhookConfigs).set({
          last_triggered_at: new Date(),
          failure_count: 0,
        }).where(eq(webhookConfigs.id, hook.id));
      } catch (err: any) {
        await db.update(webhookConfigs).set({
          failure_count: (hook.failure_count || 0) + 1,
          updated_at: new Date(),
        }).where(eq(webhookConfigs.id, hook.id));
      }
    }
  } catch (err: any) {
    console.error("[Webhook] dispatch error:", err.message);
  }
}

export default router;
