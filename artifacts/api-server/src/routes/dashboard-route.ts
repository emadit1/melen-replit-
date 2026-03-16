import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { tickets, users, departments } from "@workspace/db";
import { eq, and, sql, desc, count } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";

const router: IRouter = Router();

router.get("/dashboard/stats", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const where = eq(tickets.company_id, companyId);

    const [total] = await db.select({ count: count() }).from(tickets).where(where);
    const [open] = await db.select({ count: count() }).from(tickets).where(and(where, eq(tickets.status, "open")));
    const [progress] = await db.select({ count: count() }).from(tickets).where(and(where, eq(tickets.status, "progress")));
    const [waiting] = await db.select({ count: count() }).from(tickets).where(and(where, eq(tickets.status, "waiting")));
    const [closed] = await db.select({ count: count() }).from(tickets).where(and(where, eq(tickets.status, "closed")));

    const [overdue] = await db.select({ count: count() }).from(tickets).where(
      and(where, sql`sla_deadline < NOW()`, sql`status NOT IN ('closed', 'resolved')`)
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const [todayCount] = await db.select({ count: count() }).from(tickets).where(
      and(where, sql`created_at >= ${today}`)
    );

    const avgRes = await db.select({
      avg: sql<number>`COALESCE(AVG(EXTRACT(EPOCH FROM (closed_at - created_at)) / 3600), 0)`,
    }).from(tickets).where(and(where, sql`closed_at IS NOT NULL`));

    const recentTickets = await db
      .select({
        id: tickets.id,
        ticket_number: tickets.ticket_number,
        customer_name: tickets.customer_name,
        status: tickets.status,
        priority: tickets.priority,
        channel: tickets.channel,
        created_at: tickets.created_at,
        assigned_to_name: users.full_name,
      })
      .from(tickets)
      .leftJoin(users, eq(tickets.assigned_to, users.id))
      .where(where)
      .orderBy(desc(tickets.created_at))
      .limit(5);

    const byDept = await db.execute(sql`
      SELECT COALESCE(d.name, 'بدون قسم') as department, COUNT(*)::int as count
      FROM tickets t
      LEFT JOIN departments d ON t.department_id = d.id
      WHERE t.company_id = ${companyId}
      GROUP BY d.name
      ORDER BY count DESC
    `);

    const byStatus = await db.execute(sql`
      SELECT status, COUNT(*)::int as count
      FROM tickets WHERE company_id = ${companyId}
      GROUP BY status
    `);

    const byChannel = await db.execute(sql`
      SELECT channel, COUNT(*)::int as count
      FROM tickets WHERE company_id = ${companyId}
      GROUP BY channel
    `);

    const agentPerf = await db.execute(sql`
      SELECT u.full_name as agent_name,
             COUNT(*)::int as assigned,
             COUNT(CASE WHEN t.status IN ('closed','resolved') THEN 1 END)::int as closed,
             COALESCE(AVG(CASE WHEN t.closed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (t.closed_at - t.created_at)) / 3600 END), 0) as avg_hours
      FROM tickets t
      JOIN users u ON t.assigned_to = u.id
      WHERE t.company_id = ${companyId}
      GROUP BY u.full_name
      ORDER BY assigned DESC
    `);

    return res.json({
      total_tickets: total.count,
      open_tickets: open.count,
      in_progress_tickets: progress.count,
      waiting_tickets: waiting.count,
      closed_tickets: closed.count,
      overdue_tickets: overdue.count,
      avg_resolution_hours: Math.round((avgRes[0]?.avg || 0) * 10) / 10,
      tickets_today: todayCount.count,
      recent_tickets: recentTickets.map(t => ({
        ...t,
        created_at: t.created_at.toISOString(),
      })),
      tickets_by_department: byDept.rows || [],
      tickets_by_status: byStatus.rows || [],
      tickets_by_channel: byChannel.rows || [],
      agent_performance: agentPerf.rows || [],
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
