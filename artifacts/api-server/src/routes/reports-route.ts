import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { tickets, users, departments, notes, dashboardConfigs } from "@workspace/db";
import { eq, and, sql, count, gte, lte, desc } from "drizzle-orm";
import { authMiddleware } from "../middleware/auth";

const router: IRouter = Router();

function parseDateRange(req: any) {
  const companyId = req.user!.company_id;
  const dateFrom = req.query.date_from ? new Date(req.query.date_from as string) : (() => { const d = new Date(); d.setDate(d.getDate() - 30); d.setHours(0, 0, 0, 0); return d; })();
  const dateTo = req.query.date_to ? new Date(req.query.date_to as string) : new Date();
  dateFrom.setHours(0, 0, 0, 0);
  dateTo.setHours(23, 59, 59, 999);
  return { companyId, dateFrom, dateTo };
}

function sanitizeCsvValue(val: string): string {
  if (val.length > 0 && "=+-@\t\r".includes(val[0])) {
    return "'" + val;
  }
  return val;
}

function dateFilter(companyId: number, dateFrom: Date, dateTo: Date) {
  return and(
    eq(tickets.company_id, companyId),
    gte(tickets.created_at, dateFrom),
    lte(tickets.created_at, dateTo)
  );
}

router.get("/reports/overview", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);
    const where = dateFilter(companyId, dateFrom, dateTo);

    const result = await db.execute(sql`
      WITH range_tickets AS (
        SELECT * FROM tickets
        WHERE company_id = ${companyId}
          AND created_at >= ${dateFrom}
          AND created_at <= ${dateTo}
      ),
      frt AS (
        SELECT AVG(EXTRACT(EPOCH FROM (n.created_at - t.created_at)) / 60) as avg_frt_minutes
        FROM range_tickets t
        JOIN LATERAL (
          SELECT created_at FROM notes
          WHERE ticket_id = t.id AND author_id IS NOT NULL
          ORDER BY created_at ASC LIMIT 1
        ) n ON true
      ),
      resolution AS (
        SELECT
          AVG(CASE WHEN closed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (closed_at - created_at)) / 3600 END) as avg_resolution_hours,
          COUNT(CASE WHEN closed_at IS NOT NULL THEN 1 END)::int as resolved_count
        FROM range_tickets
      ),
      sla AS (
        SELECT
          COUNT(CASE WHEN sla_deadline IS NOT NULL AND (closed_at IS NOT NULL AND closed_at <= sla_deadline OR status NOT IN ('closed','resolved') AND sla_deadline > NOW()) THEN 1 END)::int as sla_met,
          COUNT(CASE WHEN sla_deadline IS NOT NULL THEN 1 END)::int as sla_total
        FROM range_tickets
      ),
      backlog AS (
        SELECT COUNT(*)::int as backlog_count
        FROM tickets
        WHERE company_id = ${companyId}
          AND status NOT IN ('closed', 'resolved')
      ),
      reopen AS (
        SELECT
          COUNT(CASE WHEN status = 'open' AND closed_at IS NOT NULL THEN 1 END)::int as reopened,
          COUNT(CASE WHEN closed_at IS NOT NULL THEN 1 END)::int as ever_closed
        FROM range_tickets
      ),
      totals AS (
        SELECT COUNT(*)::int as total FROM range_tickets
      )
      SELECT
        t.total,
        COALESCE(f.avg_frt_minutes, 0) as avg_frt_minutes,
        COALESCE(r.avg_resolution_hours, 0) as avg_resolution_hours,
        r.resolved_count,
        s.sla_met, s.sla_total,
        b.backlog_count,
        re.reopened, re.ever_closed
      FROM totals t, frt f, resolution r, sla s, backlog b, reopen re
    `);

    const row = (result.rows as any[])[0] || {};
    const slaRate = row.sla_total > 0 ? Math.round((row.sla_met / row.sla_total) * 100) : 100;
    const reopenRate = row.ever_closed > 0 ? Math.round((row.reopened / row.ever_closed) * 100) : 0;

    return res.json({
      total_tickets: row.total || 0,
      avg_frt_minutes: Math.round((row.avg_frt_minutes || 0) * 10) / 10,
      avg_resolution_hours: Math.round((row.avg_resolution_hours || 0) * 10) / 10,
      resolved_count: row.resolved_count || 0,
      sla_compliance: slaRate,
      sla_met: row.sla_met || 0,
      sla_total: row.sla_total || 0,
      backlog_count: row.backlog_count || 0,
      reopen_rate: reopenRate,
      reopened_count: row.reopened || 0,
      csat_score: 0,
      date_from: dateFrom.toISOString(),
      date_to: dateTo.toISOString(),
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/heatmap", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);

    const result = await db.execute(sql`
      SELECT
        EXTRACT(DOW FROM created_at) as day_of_week,
        EXTRACT(HOUR FROM created_at) as hour_of_day,
        COUNT(*)::int as ticket_count
      FROM tickets
      WHERE company_id = ${companyId}
        AND created_at >= ${dateFrom}
        AND created_at <= ${dateTo}
      GROUP BY day_of_week, hour_of_day
      ORDER BY day_of_week, hour_of_day
    `);

    return res.json({ heatmap: result.rows || [] });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/trends", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);

    const result = await db.execute(sql`
      WITH created AS (
        SELECT created_at::date as date, COUNT(*)::int as created
        FROM tickets
        WHERE company_id = ${companyId}
          AND created_at >= ${dateFrom} AND created_at <= ${dateTo}
        GROUP BY created_at::date
      ),
      resolved AS (
        SELECT closed_at::date as date, COUNT(*)::int as resolved
        FROM tickets
        WHERE company_id = ${companyId}
          AND closed_at IS NOT NULL
          AND closed_at >= ${dateFrom} AND closed_at <= ${dateTo}
        GROUP BY closed_at::date
      )
      SELECT
        COALESCE(c.date, r.date) as date,
        COALESCE(c.created, 0) as created,
        COALESCE(r.resolved, 0) as resolved
      FROM created c
      FULL OUTER JOIN resolved r ON c.date = r.date
      ORDER BY date
    `);

    return res.json({ trends: result.rows || [] });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/comparison", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const p1From = new Date(req.query.p1_from as string || new Date(Date.now() - 7 * 86400000).toISOString());
    const p1To = new Date(req.query.p1_to as string || new Date().toISOString());
    const p2From = new Date(req.query.p2_from as string || new Date(Date.now() - 14 * 86400000).toISOString());
    const p2To = new Date(req.query.p2_to as string || new Date(Date.now() - 7 * 86400000).toISOString());

    const result = await db.execute(sql`
      WITH p1 AS (
        SELECT
          COUNT(*)::int as total,
          COUNT(CASE WHEN status IN ('closed','resolved') THEN 1 END)::int as resolved,
          COALESCE(AVG(CASE WHEN closed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (closed_at - created_at)) / 3600 END), 0) as avg_resolution,
          COUNT(CASE WHEN sla_deadline IS NOT NULL AND closed_at IS NOT NULL AND closed_at <= sla_deadline THEN 1 END)::int as sla_met,
          COUNT(CASE WHEN sla_deadline IS NOT NULL THEN 1 END)::int as sla_total
        FROM tickets WHERE company_id = ${companyId} AND created_at >= ${p1From} AND created_at <= ${p1To}
      ),
      p2 AS (
        SELECT
          COUNT(*)::int as total,
          COUNT(CASE WHEN status IN ('closed','resolved') THEN 1 END)::int as resolved,
          COALESCE(AVG(CASE WHEN closed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (closed_at - created_at)) / 3600 END), 0) as avg_resolution,
          COUNT(CASE WHEN sla_deadline IS NOT NULL AND closed_at IS NOT NULL AND closed_at <= sla_deadline THEN 1 END)::int as sla_met,
          COUNT(CASE WHEN sla_deadline IS NOT NULL THEN 1 END)::int as sla_total
        FROM tickets WHERE company_id = ${companyId} AND created_at >= ${p2From} AND created_at <= ${p2To}
      )
      SELECT
        p1.total as p1_total, p1.resolved as p1_resolved, p1.avg_resolution as p1_avg_resolution, p1.sla_met as p1_sla_met, p1.sla_total as p1_sla_total,
        p2.total as p2_total, p2.resolved as p2_resolved, p2.avg_resolution as p2_avg_resolution, p2.sla_met as p2_sla_met, p2.sla_total as p2_sla_total
      FROM p1, p2
    `);

    const row = (result.rows as any[])[0] || {};
    return res.json({
      period1: {
        from: p1From.toISOString(), to: p1To.toISOString(),
        total: row.p1_total || 0, resolved: row.p1_resolved || 0,
        avg_resolution_hours: Math.round((row.p1_avg_resolution || 0) * 10) / 10,
        sla_compliance: row.p1_sla_total > 0 ? Math.round((row.p1_sla_met / row.p1_sla_total) * 100) : 100,
      },
      period2: {
        from: p2From.toISOString(), to: p2To.toISOString(),
        total: row.p2_total || 0, resolved: row.p2_resolved || 0,
        avg_resolution_hours: Math.round((row.p2_avg_resolution || 0) * 10) / 10,
        sla_compliance: row.p2_sla_total > 0 ? Math.round((row.p2_sla_met / row.p2_sla_total) * 100) : 100,
      },
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/agents", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);

    const result = await db.execute(sql`
      SELECT
        u.id as agent_id,
        u.full_name as agent_name,
        u.role,
        COALESCE(d.name, '') as department,
        COUNT(t.id)::int as total_tickets,
        COUNT(CASE WHEN t.status IN ('closed','resolved') THEN 1 END)::int as resolved,
        COUNT(CASE WHEN t.status NOT IN ('closed','resolved') THEN 1 END)::int as open_tickets,
        COALESCE(AVG(CASE WHEN t.closed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (t.closed_at - t.created_at)) / 3600 END), 0) as avg_resolution_hours,
        COALESCE(
          AVG(first_note.frt_minutes), 0
        ) as avg_frt_minutes,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL AND t.closed_at IS NOT NULL AND t.closed_at <= t.sla_deadline THEN 1 END)::int as sla_met,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL THEN 1 END)::int as sla_total
      FROM users u
      LEFT JOIN tickets t ON t.assigned_to = u.id AND t.company_id = ${companyId}
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
      LEFT JOIN departments d ON u.department_id = d.id
      LEFT JOIN LATERAL (
        SELECT EXTRACT(EPOCH FROM (n.created_at - t.created_at)) / 60 as frt_minutes
        FROM notes n WHERE n.ticket_id = t.id AND n.author_id IS NOT NULL
        ORDER BY n.created_at ASC LIMIT 1
      ) first_note ON true
      WHERE u.company_id = ${companyId} AND u.role IN ('agent', 'supervisor', 'admin')
      GROUP BY u.id, u.full_name, u.role, d.name
      ORDER BY total_tickets DESC
    `);

    return res.json({ agents: result.rows || [] });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/departments", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);

    const result = await db.execute(sql`
      SELECT
        COALESCE(d.name, 'بدون قسم') as department_name,
        d.id as department_id,
        d.color,
        COUNT(t.id)::int as total_tickets,
        COUNT(CASE WHEN t.status IN ('closed','resolved') THEN 1 END)::int as resolved,
        COUNT(CASE WHEN t.status NOT IN ('closed','resolved') THEN 1 END)::int as open_tickets,
        COALESCE(AVG(CASE WHEN t.closed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (t.closed_at - t.created_at)) / 3600 END), 0) as avg_resolution_hours,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL AND t.closed_at IS NOT NULL AND t.closed_at <= t.sla_deadline THEN 1 END)::int as sla_met,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL THEN 1 END)::int as sla_total
      FROM departments d
      LEFT JOIN tickets t ON t.department_id = d.id AND t.company_id = ${companyId}
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
      WHERE d.company_id = ${companyId}
      GROUP BY d.id, d.name, d.color
      ORDER BY total_tickets DESC
    `);

    return res.json({ departments: result.rows || [] });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/ticket-reasons", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);

    const result = await db.execute(sql`
      SELECT
        COALESCE(category, 'غير محدد') as category,
        COUNT(*)::int as ticket_count,
        ROUND(COUNT(*)::numeric / NULLIF(SUM(COUNT(*)) OVER (), 0) * 100, 1) as percentage
      FROM tickets
      WHERE company_id = ${companyId}
        AND created_at >= ${dateFrom}
        AND created_at <= ${dateTo}
      GROUP BY category
      ORDER BY ticket_count DESC
      LIMIT 15
    `);

    return res.json({ reasons: result.rows || [] });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/sla", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);

    const byDept = await db.execute(sql`
      SELECT
        COALESCE(d.name, 'بدون قسم') as name,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL THEN 1 END)::int as total,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL AND t.closed_at IS NOT NULL AND t.closed_at <= t.sla_deadline THEN 1 END)::int as met,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL AND ((t.closed_at IS NOT NULL AND t.closed_at > t.sla_deadline) OR (t.status NOT IN ('closed','resolved') AND t.sla_deadline < NOW())) THEN 1 END)::int as breached
      FROM tickets t
      LEFT JOIN departments d ON t.department_id = d.id
      WHERE t.company_id = ${companyId}
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
      GROUP BY d.name
      ORDER BY total DESC
    `);

    const byAgent = await db.execute(sql`
      SELECT
        u.full_name as name,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL THEN 1 END)::int as total,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL AND t.closed_at IS NOT NULL AND t.closed_at <= t.sla_deadline THEN 1 END)::int as met,
        COUNT(CASE WHEN t.sla_deadline IS NOT NULL AND ((t.closed_at IS NOT NULL AND t.closed_at > t.sla_deadline) OR (t.status NOT IN ('closed','resolved') AND t.sla_deadline < NOW())) THEN 1 END)::int as breached
      FROM tickets t
      JOIN users u ON t.assigned_to = u.id
      WHERE t.company_id = ${companyId}
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
      GROUP BY u.full_name
      ORDER BY total DESC
    `);

    return res.json({
      by_department: byDept.rows || [],
      by_agent: byAgent.rows || [],
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/backlog", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;

    const result = await db.execute(sql`
      SELECT
        CASE
          WHEN EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 < 24 THEN 'أقل من يوم'
          WHEN EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 < 72 THEN '1-3 أيام'
          WHEN EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 < 168 THEN '3-7 أيام'
          ELSE 'أكثر من أسبوع'
        END as age_bucket,
        COUNT(*)::int as ticket_count,
        CASE
          WHEN EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 < 24 THEN 1
          WHEN EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 < 72 THEN 2
          WHEN EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 < 168 THEN 3
          ELSE 4
        END as sort_order
      FROM tickets
      WHERE company_id = ${companyId}
        AND status NOT IN ('closed', 'resolved')
      GROUP BY age_bucket, sort_order
      ORDER BY sort_order
    `);

    const [totalRow] = await db.select({ count: count() }).from(tickets).where(
      and(eq(tickets.company_id, companyId), sql`status NOT IN ('closed', 'resolved')`)
    );

    return res.json({
      total_backlog: totalRow?.count || 0,
      by_age: result.rows || [],
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/forecast", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;

    const result = await db.execute(sql`
      SELECT
        created_at::date as date,
        COUNT(*)::int as ticket_count,
        EXTRACT(DOW FROM created_at) as day_of_week
      FROM tickets
      WHERE company_id = ${companyId}
        AND created_at >= NOW() - INTERVAL '8 weeks'
      GROUP BY created_at::date, EXTRACT(DOW FROM created_at)
      ORDER BY date
    `);

    const history = (result.rows as any[]) || [];

    const dayAvg: Record<number, { sum: number; count: number }> = {};
    for (const row of history) {
      const dow = Number(row.day_of_week);
      if (!dayAvg[dow]) dayAvg[dow] = { sum: 0, count: 0 };
      dayAvg[dow].sum += Number(row.ticket_count);
      dayAvg[dow].count += 1;
    }

    const forecast: { date: string; predicted: number }[] = [];
    const today = new Date();
    for (let i = 1; i <= 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() + i);
      const dow = d.getDay();
      const avg = dayAvg[dow] ? Math.round(dayAvg[dow].sum / dayAvg[dow].count) : 0;
      forecast.push({ date: d.toISOString().split("T")[0], predicted: avg });
    }

    const totalDaily = history.reduce((s: number, r: any) => s + Number(r.ticket_count), 0);
    const avgDaily = history.length > 0 ? Math.round(totalDaily / history.length) : 0;

    return res.json({
      history: history.map((r: any) => ({ date: r.date, count: Number(r.ticket_count) })),
      forecast,
      avg_daily: avgDaily,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/spike-check", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;

    const result = await db.execute(sql`
      WITH daily AS (
        SELECT created_at::date as date, COUNT(*)::int as cnt
        FROM tickets WHERE company_id = ${companyId} AND created_at >= NOW() - INTERVAL '30 days'
        GROUP BY created_at::date
      ),
      stats AS (
        SELECT AVG(cnt) as avg_daily, STDDEV(cnt) as stddev_daily FROM daily
      ),
      today_count AS (
        SELECT COUNT(*)::int as cnt FROM tickets
        WHERE company_id = ${companyId} AND created_at >= CURRENT_DATE
      )
      SELECT
        t.cnt as today_count,
        s.avg_daily,
        s.stddev_daily,
        CASE WHEN t.cnt > s.avg_daily + 2 * COALESCE(s.stddev_daily, 0) THEN true ELSE false END as is_spike
      FROM today_count t, stats s
    `);

    const row = (result.rows as any[])[0] || {};
    return res.json({
      today_count: Number(row.today_count) || 0,
      avg_daily: Math.round(Number(row.avg_daily) || 0),
      is_spike: row.is_spike || false,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/reports/export", authMiddleware, async (req, res) => {
  try {
    const { companyId, dateFrom, dateTo } = parseDateRange(req);
    const type = (req.query.type as string) || "tickets";

    if (type === "tickets") {
      const result = await db.execute(sql`
        SELECT
          t.ticket_number as "رقم التذكرة",
          t.subject as "الموضوع",
          t.customer_name as "العميل",
          t.status as "الحالة",
          t.priority as "الأولوية",
          COALESCE(d.name, '') as "القسم",
          COALESCE(u.full_name, '') as "المسؤول",
          t.category as "الفئة",
          t.channel as "القناة",
          t.created_at as "تاريخ الإنشاء",
          t.closed_at as "تاريخ الإغلاق",
          t.sla_deadline as "موعد SLA"
        FROM tickets t
        LEFT JOIN departments d ON t.department_id = d.id
        LEFT JOIN users u ON t.assigned_to = u.id
        WHERE t.company_id = ${companyId}
          AND t.created_at >= ${dateFrom}
          AND t.created_at <= ${dateTo}
        ORDER BY t.created_at DESC
      `);

      const rows = result.rows as any[];
      if (rows.length === 0) {
        return res.status(200).json({ message: "لا توجد بيانات للتصدير" });
      }

      const headers = Object.keys(rows[0]);
      const csvLines = [
        "\uFEFF" + headers.join(","),
        ...rows.map(r => headers.map(h => {
          let val = r[h] == null ? "" : String(r[h]);
          val = sanitizeCsvValue(val);
          return val.includes(",") || val.includes('"') || val.includes("\n")
            ? `"${val.replace(/"/g, '""')}"`
            : val;
        }).join(","))
      ];

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="tickets_report_${dateFrom.toISOString().split("T")[0]}_${dateTo.toISOString().split("T")[0]}.csv"`);
      return res.send(csvLines.join("\n"));
    }

    if (type === "agents") {
      const result = await db.execute(sql`
        SELECT
          u.full_name as "الموظف",
          COALESCE(d.name, '') as "القسم",
          COUNT(t.id)::int as "إجمالي التذاكر",
          COUNT(CASE WHEN t.status IN ('closed','resolved') THEN 1 END)::int as "المحلولة",
          COALESCE(ROUND(AVG(CASE WHEN t.closed_at IS NOT NULL THEN EXTRACT(EPOCH FROM (t.closed_at - t.created_at)) / 3600 END)::numeric, 1), 0) as "متوسط وقت الحل (ساعة)"
        FROM users u
        LEFT JOIN tickets t ON t.assigned_to = u.id AND t.company_id = ${companyId}
          AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
        LEFT JOIN departments d ON u.department_id = d.id
        WHERE u.company_id = ${companyId} AND u.role IN ('agent','supervisor','admin')
        GROUP BY u.full_name, d.name
        ORDER BY "إجمالي التذاكر" DESC
      `);

      const rows = result.rows as any[];
      if (rows.length === 0) return res.status(200).json({ message: "لا توجد بيانات" });

      const headers = Object.keys(rows[0]);
      const csvLines = [
        "\uFEFF" + headers.join(","),
        ...rows.map(r => headers.map(h => {
          let val = r[h] == null ? "" : String(r[h]);
          val = sanitizeCsvValue(val);
          return val.includes(",") || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
        }).join(","))
      ];

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="agents_report.csv"`);
      return res.send(csvLines.join("\n"));
    }

    return res.status(400).json({ message: "نوع التقرير غير صالح" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/dashboard/config", authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const companyId = req.user!.company_id;

    const [config] = await db
      .select()
      .from(dashboardConfigs)
      .where(and(eq(dashboardConfigs.user_id, userId), eq(dashboardConfigs.company_id, companyId)));

    if (!config) {
      return res.json({ widgets: null });
    }

    return res.json({ widgets: config.widgets });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.put("/dashboard/config", authMiddleware, async (req, res) => {
  try {
    const userId = req.user!.id;
    const companyId = req.user!.company_id;
    const { widgets } = req.body;

    if (!Array.isArray(widgets)) {
      return res.status(400).json({ message: "widgets must be an array" });
    }

    const [existing] = await db
      .select()
      .from(dashboardConfigs)
      .where(and(eq(dashboardConfigs.user_id, userId), eq(dashboardConfigs.company_id, companyId)));

    if (existing) {
      await db
        .update(dashboardConfigs)
        .set({ widgets, updated_at: new Date() })
        .where(eq(dashboardConfigs.id, existing.id));
    } else {
      await db.insert(dashboardConfigs).values({
        company_id: companyId,
        user_id: userId,
        widgets,
      });
    }

    return res.json({ success: true });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
