import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { auditLogs, users } from "@workspace/db";
import { eq, and, desc, count } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

router.get("/audit-logs", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { ticket_id, user_id, action, page = "1", limit = "50" } = req.query;
    const pageNum = parseInt(page as string) || 1;
    const limitNum = parseInt(limit as string) || 50;
    const offset = (pageNum - 1) * limitNum;

    let conditions: any[] = [eq(auditLogs.company_id, companyId)];
    if (ticket_id) conditions.push(eq(auditLogs.ticket_id, parseInt(ticket_id as string)));
    if (user_id) conditions.push(eq(auditLogs.user_id, parseInt(user_id as string)));
    if (action) conditions.push(eq(auditLogs.action, action as string));

    const where = and(...conditions);

    const rows = await db
      .select({
        id: auditLogs.id,
        ticket_id: auditLogs.ticket_id,
        user_id: auditLogs.user_id,
        user_name: users.full_name,
        action: auditLogs.action,
        details: auditLogs.details,
        created_at: auditLogs.created_at,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.user_id, users.id))
      .where(where)
      .orderBy(desc(auditLogs.created_at))
      .limit(limitNum)
      .offset(offset);

    const [totalResult] = await db.select({ count: count() }).from(auditLogs).where(where);

    return res.json({
      logs: rows.map(r => ({
        ...r,
        created_at: r.created_at.toISOString(),
      })),
      total: totalResult.count,
      page: pageNum,
      limit: limitNum,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
