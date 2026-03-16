import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { notifications } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";

const router: IRouter = Router();

router.get("/notifications", authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const companyId = req.user!.company_id;
    const { unread_only } = req.query;

    let conditions: any[] = [
      eq(notifications.company_id, companyId),
      eq(notifications.user_id, userId),
    ];
    if (unread_only === "true") {
      conditions.push(eq(notifications.read, false));
    }

    const rows = await db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.created_at))
      .limit(50);

    return res.json(rows.map(n => ({
      ...n,
      created_at: n.created_at.toISOString(),
    })));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/notifications/:id/read", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const userId = req.user!.id;

    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.id, id), eq(notifications.user_id, userId)));

    return res.json({ message: "تم تحديد الإشعار كمقروء" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/notifications/read-all", authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const companyId = req.user!.company_id;

    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.user_id, userId), eq(notifications.company_id, companyId)));

    return res.json({ message: "تم تحديد جميع الإشعارات كمقروءة" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
