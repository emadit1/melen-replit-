import { Router, type IRouter } from "express";
import { authMiddleware } from "../middleware/auth";

const router: IRouter = Router();

router.get("/salla/order/:orderNumber", authMiddleware, async (req, res) => {
  try {
    const { orderNumber } = req.params;
    const sallaToken = process.env.SALLA_TOKEN;

    if (!sallaToken) {
      return res.status(400).json({ message: "رمز Salla غير مُعَد" });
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
      created_at: order.date?.date,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
