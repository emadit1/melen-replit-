import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { settings } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";

const router: IRouter = Router();

async function getSallaToken(companyId: number): Promise<string | null> {
  const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
  return row?.salla_token || process.env.SALLA_TOKEN || null;
}

router.get("/salla/order/:orderNumber", authMiddleware, async (req, res) => {
  try {
    const orderNumber = req.params.orderNumber as string;
    const sallaToken = await getSallaToken(req.user!.company_id);

    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true });
    }

    const response = await fetch(`https://api.salla.dev/admin/v2/orders/${orderNumber}`, {
      headers: {
        Authorization: `Bearer ${sallaToken}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({ message: "خطأ في جلب بيانات الطلب من سلة" });
    }

    const data = (await response.json()) as Record<string, any>;
    const order = data.data;

    return res.json({
      id: order.id,
      reference_id: order.reference_id,
      status: order.status?.name || order.status,
      total: order.total?.amount,
      currency: order.total?.currency,
      customer_name: `${order.customer?.first_name || ""} ${order.customer?.last_name || ""}`.trim(),
      customer_phone: order.customer?.mobile,
      customer_email: order.customer?.email,
      items: (order.items || []).map((item: any) => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price?.amount,
      })),
      shipping: {
        method: order.shipping?.method,
        status: order.shipping?.status?.name || order.shipping?.status,
        tracking_number: order.shipping?.tracking_number,
        tracking_url: order.shipping?.tracking_url,
      },
      payment: {
        method: order.payment_method,
        status: order.payment?.status,
      },
      created_at: order.date?.date,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/salla/customer/:phone", authMiddleware, async (req, res) => {
  try {
    const phone = req.params.phone as string;
    const sallaToken = await getSallaToken(req.user!.company_id);

    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true });
    }

    const response = await fetch(`https://api.salla.dev/admin/v2/customers?keyword=${encodeURIComponent(phone)}`, {
      headers: {
        Authorization: `Bearer ${sallaToken}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({ message: "خطأ في البحث عن الزبون في سلة" });
    }

    const data = (await response.json()) as Record<string, any>;
    const customers = (data.data || []).map((c: any) => ({
      id: c.id,
      name: `${c.first_name || ""} ${c.last_name || ""}`.trim(),
      phone: c.mobile,
      email: c.email,
      orders_count: c.orders_count,
      total_spent: c.total_spent,
      created_at: c.created_at?.date,
    }));

    return res.json({ customers });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/salla/orders", authMiddleware, async (req, res) => {
  try {
    const sallaToken = await getSallaToken(req.user!.company_id);
    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد", not_configured: true });
    }

    const { phone, email } = req.query;
    let url = "https://api.salla.dev/admin/v2/orders?per_page=5";
    if (phone) url += `&keyword=${encodeURIComponent(phone as string)}`;

    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${sallaToken}`,
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      return res.status(response.status).json({ message: "خطأ في جلب الطلبات من سلة" });
    }

    const data = (await response.json()) as Record<string, any>;
    const orders = (data.data || []).map((order: any) => ({
      id: order.id,
      reference_id: order.reference_id,
      status: order.status?.name || order.status,
      total: order.total?.amount,
      currency: order.total?.currency,
      items_count: order.items?.length || 0,
      created_at: order.date?.date,
    }));

    return res.json({ orders });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
