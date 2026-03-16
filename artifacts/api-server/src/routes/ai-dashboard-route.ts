import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { aiUsageLogs } from "@workspace/db";
import { eq, and, desc, sql, count } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

router.get("/ai/dashboard/stats", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;

    const totalRequests = await db
      .select({ total: count() })
      .from(aiUsageLogs)
      .where(eq(aiUsageLogs.company_id, companyId));

    const byProvider = await db
      .select({
        provider: aiUsageLogs.provider,
        total: count(),
        total_input_tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.input_tokens}), 0)`,
        total_output_tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.output_tokens}), 0)`,
      })
      .from(aiUsageLogs)
      .where(eq(aiUsageLogs.company_id, companyId))
      .groupBy(aiUsageLogs.provider);

    const byTask = await db
      .select({
        task_type: aiUsageLogs.task_type,
        total: count(),
        total_input_tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.input_tokens}), 0)`,
        total_output_tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.output_tokens}), 0)`,
      })
      .from(aiUsageLogs)
      .where(eq(aiUsageLogs.company_id, companyId))
      .groupBy(aiUsageLogs.task_type);

    const byModel = await db
      .select({
        model: aiUsageLogs.model,
        provider: aiUsageLogs.provider,
        total: count(),
        total_input_tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.input_tokens}), 0)`,
        total_output_tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.output_tokens}), 0)`,
      })
      .from(aiUsageLogs)
      .where(eq(aiUsageLogs.company_id, companyId))
      .groupBy(aiUsageLogs.model, aiUsageLogs.provider);

    const recentUsage = await db
      .select({
        date: sql<string>`DATE(${aiUsageLogs.created_at})`,
        total: count(),
        total_tokens: sql<number>`COALESCE(SUM(${aiUsageLogs.input_tokens} + ${aiUsageLogs.output_tokens}), 0)`,
      })
      .from(aiUsageLogs)
      .where(eq(aiUsageLogs.company_id, companyId))
      .groupBy(sql`DATE(${aiUsageLogs.created_at})`)
      .orderBy(sql`DATE(${aiUsageLogs.created_at})`)
      .limit(30);

    const autoReplyCount = await db
      .select({ total: count() })
      .from(aiUsageLogs)
      .where(and(eq(aiUsageLogs.company_id, companyId), eq(aiUsageLogs.task_type, "auto_reply")));

    return res.json({
      total_requests: totalRequests[0]?.total ?? 0,
      auto_reply_count: autoReplyCount[0]?.total ?? 0,
      automation_rate: totalRequests[0]?.total
        ? Math.round(((autoReplyCount[0]?.total ?? 0) / (totalRequests[0]?.total ?? 1)) * 100)
        : 0,
      by_provider: byProvider,
      by_task: byTask,
      by_model: byModel,
      recent_usage: recentUsage,
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
  }
});

export default router;
