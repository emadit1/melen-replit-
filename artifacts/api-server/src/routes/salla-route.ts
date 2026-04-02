import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { settings, companies } from "@workspace/db";
import { eq, asc } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";
import { getSallaAccessToken, readSallaErrorBody, sallaAdminGet, SALLA_ADMIN_API } from "../services/salla-api";

const router: IRouter = Router();

async function resolveWebhookCompanyId(): Promise<number> {
  const raw = process.env.SALLA_COMPANY_ID ?? process.env.SALLA_DEFAULT_COMPANY_ID;
  if (raw) {
    const n = Number(raw);
    if (!Number.isNaN(n) && n > 0) return n;
  }
  const [c] = await db.select({ id: companies.id }).from(companies).orderBy(asc(companies.id)).limit(1);
  return c?.id ?? 1;
}

/** ويبهوك شركاء سلة: يستقبل `app.store.authorize` ويحفظ الرموز — بدون مصادقة JWT. */
router.post("/salla/webhook", async (req, res) => {
  try {
    const body = req.body as {
      event?: string;
      data?: { access_token?: string; refresh_token?: string; expires?: number };
    };
    const event = body?.event;
    if (event !== "app.store.authorize") {
      return res.status(200).json({ ok: true, ignored: event ?? null });
    }
    const accessToken = body?.data?.access_token;
    const refreshToken = body?.data?.refresh_token;
    if (!accessToken || typeof accessToken !== "string") {
      console.warn("[salla/webhook] app.store.authorize بدون access_token");
      return res.status(400).json({ message: "missing access_token" });
    }

    const companyId = await resolveWebhookCompanyId();
    const [existing] = await db.select().from(settings).where(eq(settings.company_id, companyId));

    if (!existing) {
      await db.insert(settings).values({
        company_id: companyId,
        salla_token: accessToken,
        salla_refresh_token: refreshToken ?? null,
        updated_at: new Date(),
      });
    } else {
      await db
        .update(settings)
        .set({
          salla_token: accessToken,
          salla_refresh_token: refreshToken ?? null,
          updated_at: new Date(),
        })
        .where(eq(settings.company_id, companyId));
    }

    console.log(`[salla/webhook] تم حفظ رمز الوصول لشركة ${companyId}`);
    return res.status(200).json({ ok: true, company_id: companyId });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[salla/webhook]", msg);
    return res.status(500).json({ message: msg });
  }
});

router.get("/salla/test", authMiddleware, async (req, res) => {
  try {
    const sallaToken = await getSallaAccessToken(req.user!.company_id);
    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true });
    }

    const response = await fetch(`${SALLA_ADMIN_API}/orders?per_page=1`, {
      headers: {
        Authorization: `Bearer ${sallaToken}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      const detail = await readSallaErrorBody(response);
      return res.status(response.status).json({
        message: "فشل التحقق من سلة",
        detail,
        status: response.status,
      });
    }

    return res.json({ ok: true, message: "الاتصال بسلة يعمل" });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

/** تصنيفات المتجر — للواجهة أو للتكامل */
router.get("/salla/categories", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(100, Math.max(1, Number(req.query.per_page) || 40));
    const keyword = typeof req.query.keyword === "string" ? req.query.keyword : undefined;
    const status = typeof req.query.status === "string" ? req.query.status : "active";

    const r = await sallaAdminGet(companyId, "/categories", {
      page,
      per_page: perPage,
      ...(keyword ? { keyword } : {}),
      status,
    });
    if (!r.ok) {
      if (r.status === 400) {
        return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true, detail: r.detail });
      }
      return res.status(r.status).json({ message: "خطأ من سلة", detail: r.detail });
    }
    return res.json(r.json);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

/** قائمة منتجات — format=light يقلّل الحجم */
router.get("/salla/products", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(100, Math.max(1, Number(req.query.per_page) || 40));
    const keyword = typeof req.query.keyword === "string" ? req.query.keyword : undefined;
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const format = req.query.format === "light" ? "light" : undefined;

    const r = await sallaAdminGet(companyId, "/products", {
      page,
      per_page: perPage,
      ...(keyword ? { keyword } : {}),
      ...(category ? { category } : {}),
      ...(status ? { status } : {}),
      ...(format ? { format } : {}),
    });
    if (!r.ok) {
      if (r.status === 400) {
        return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true, detail: r.detail });
      }
      return res.status(r.status).json({ message: "خطأ من سلة", detail: r.detail });
    }
    return res.json(r.json);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

/** منتج واحد بالتفصيل (مخزون، متغيرات، صور، روابط) — يحتاج scopes المناسبة */
router.get("/salla/products/:id", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = req.params.id as string;
    if (!id) return res.status(400).json({ message: "معرف المنتج مطلوب" });

    const r = await sallaAdminGet(companyId, `/products/${encodeURIComponent(id)}`, {});
    if (!r.ok) {
      if (r.status === 400) {
        return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true, detail: r.detail });
      }
      return res.status(r.status).json({ message: "خطأ من سلة", detail: r.detail });
    }
    return res.json(r.json);
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.get("/salla/order/:orderNumber", authMiddleware, async (req, res) => {
  try {
    const orderNumber = req.params.orderNumber as string;
    const sallaToken = await getSallaAccessToken(req.user!.company_id);

    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true });
    }

    const response = await fetch(`${SALLA_ADMIN_API}/orders/${encodeURIComponent(orderNumber)}`, {
      headers: {
        Authorization: `Bearer ${sallaToken}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const detail = await readSallaErrorBody(response);
      return res.status(response.status).json({ message: "خطأ في جلب بيانات الطلب من سلة", detail });
    }

    const data = (await response.json()) as Record<string, unknown>;
    const order = data.data as Record<string, unknown>;

    return res.json({
      id: order.id,
      reference_id: order.reference_id,
      status: (order.status as { name?: string })?.name || order.status,
      total: (order.total as { amount?: unknown })?.amount,
      currency: (order.total as { currency?: unknown })?.currency,
      customer_name: `${(order.customer as { first_name?: string })?.first_name || ""} ${(order.customer as { last_name?: string })?.last_name || ""}`.trim(),
      customer_phone: (order.customer as { mobile?: string })?.mobile,
      customer_email: (order.customer as { email?: string })?.email,
      items: ((order.items as unknown[]) || []).map((item: Record<string, unknown>) => ({
        name: item.name,
        quantity: item.quantity,
        price: (item.price as { amount?: unknown })?.amount,
      })),
      shipping: {
        method: (order.shipping as { method?: unknown })?.method,
        status:
          (order.shipping as { status?: { name?: string } })?.status?.name ||
          (order.shipping as { status?: unknown })?.status,
        tracking_number: (order.shipping as { tracking_number?: string })?.tracking_number,
        tracking_url: (order.shipping as { tracking_url?: string })?.tracking_url,
      },
      payment: {
        method: order.payment_method,
        status: (order.payment as { status?: unknown })?.status,
      },
      created_at: (order.date as { date?: string })?.date,
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.get("/salla/customer/:phone", authMiddleware, async (req, res) => {
  try {
    const phone = req.params.phone as string;
    const sallaToken = await getSallaAccessToken(req.user!.company_id);

    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true });
    }

    const response = await fetch(`${SALLA_ADMIN_API}/customers?keyword=${encodeURIComponent(phone)}`, {
      headers: {
        Authorization: `Bearer ${sallaToken}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const detail = await readSallaErrorBody(response);
      return res.status(response.status).json({ message: "خطأ في البحث عن الزبون في سلة", detail });
    }

    const data = (await response.json()) as Record<string, unknown>;
    const customers = ((data.data as unknown[]) || []).map((c: Record<string, unknown>) => ({
      id: c.id,
      name: `${c.first_name || ""} ${c.last_name || ""}`.trim(),
      phone: c.mobile,
      email: c.email,
      orders_count: c.orders_count,
      total_spent: c.total_spent,
      created_at: (c.created_at as { date?: string })?.date,
    }));

    return res.json({ customers });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

router.get("/salla/orders", authMiddleware, async (req, res) => {
  try {
    const sallaToken = await getSallaAccessToken(req.user!.company_id);
    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true });
    }

    const { phone } = req.query;
    let url = `${SALLA_ADMIN_API}/orders?per_page=5`;
    if (phone) url += `&keyword=${encodeURIComponent(phone as string)}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${sallaToken}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      const detail = await readSallaErrorBody(response);
      return res.status(response.status).json({ message: "خطأ في جلب الطلبات من سلة", detail });
    }

    const data = (await response.json()) as Record<string, unknown>;
    const orders = ((data.data as unknown[]) || []).map((order: Record<string, unknown>) => ({
      id: order.id,
      reference_id: order.reference_id,
      status: (order.status as { name?: string })?.name || order.status,
      total: (order.total as { amount?: unknown })?.amount,
      currency: (order.total as { currency?: unknown })?.currency,
      items_count: Array.isArray(order.items) ? order.items.length : 0,
      created_at: (order.date as { date?: string })?.date,
    }));

    return res.json({ orders });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(500).json({ message: msg });
  }
});

export default router;
