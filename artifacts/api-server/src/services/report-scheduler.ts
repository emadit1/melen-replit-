import cron from "node-cron";
import nodemailer from "nodemailer";
import { db } from "@workspace/db";
import { scheduledReports, users } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import * as XLSX from "xlsx";

let transporter: nodemailer.Transporter | null = null;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || "587");
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;

  if (!host || !user || !pass) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return transporter;
}

interface CreatorScope {
  role: string;
  department_id: number | null;
  user_id: number;
}

function buildScopeClause(alias: string, scope: CreatorScope): string {
  if (scope.role === "admin") return "";
  if (scope.role === "supervisor" && scope.department_id) {
    return ` AND ${alias}.department_id = ${scope.department_id}`;
  }
  return ` AND ${alias}.assigned_to = ${scope.user_id}`;
}

async function resolveCreatorScope(createdBy: number, companyId: number): Promise<CreatorScope | null> {
  const result = await db.execute(sql`
    SELECT id, role, department_id FROM users
    WHERE id = ${createdBy} AND company_id = ${companyId}
    LIMIT 1
  `);
  const row = (result.rows as any[])[0];
  if (!row) return null;
  return { role: row.role, department_id: row.department_id, user_id: row.id };
}

async function validateRecipients(recipients: any[], companyId: number): Promise<string[]> {
  if (!recipients || recipients.length === 0) return [];

  const emails = recipients.map((r: any) => r.email).filter(Boolean);
  if (emails.length === 0) return [];

  const emailArray = sql.raw(`ARRAY[${emails.map((e: string) => `'${e.replace(/'/g, "''")}'`).join(",")}]`);
  const result = await db.execute(sql`
    SELECT email FROM users
    WHERE company_id = ${companyId}
      AND email = ANY(${emailArray})
      AND is_active = true
  `);
  return (result.rows as any[]).map((r: any) => r.email);
}

async function generateReportData(companyId: number, reportType: string, filters: any, scope: CreatorScope) {
  const dateFrom = filters?.date_from
    ? new Date(filters.date_from)
    : (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d; })();
  const dateTo = filters?.date_to ? new Date(filters.date_to) : new Date();
  const scopeClause = sql.raw(buildScopeClause("t", scope));

  if (reportType === "tickets") {
    const result = await db.execute(sql`
      SELECT
        t.ticket_number, t.subject, t.customer_name, t.status, t.priority,
        COALESCE(d.name, '') as department, COALESCE(u.full_name, '') as assigned_to,
        t.category, t.channel, t.created_at, t.closed_at
      FROM tickets t
      LEFT JOIN departments d ON t.department_id = d.id
      LEFT JOIN users u ON t.assigned_to = u.id
      WHERE t.company_id = ${companyId}
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
        ${scopeClause}
      ORDER BY t.created_at DESC
    `);
    return result.rows as any[];
  }

  if (reportType === "agents") {
    const deptClause = scope.role === "supervisor" && scope.department_id
      ? sql.raw(` AND u.department_id = ${scope.department_id}`)
      : scope.role === "agent"
        ? sql.raw(` AND u.id = ${scope.user_id}`)
        : sql.raw("");
    const result = await db.execute(sql`
      SELECT
        u.full_name, COALESCE(d.name, '') as department,
        COUNT(t.id)::int as total_tickets,
        COUNT(CASE WHEN t.status IN ('closed','resolved') THEN 1 END)::int as resolved
      FROM users u
      LEFT JOIN tickets t ON t.assigned_to = u.id AND t.company_id = ${companyId}
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
      LEFT JOIN departments d ON u.department_id = d.id
      WHERE u.company_id = ${companyId} AND u.role IN ('agent','supervisor','admin')
        ${deptClause}
      GROUP BY u.full_name, d.name
      ORDER BY total_tickets DESC
    `);
    return result.rows as any[];
  }

  if (reportType === "departments") {
    if (scope.role === "agent") return [];
    const deptFilter = scope.role === "supervisor" && scope.department_id
      ? sql.raw(` AND d.id = ${scope.department_id}`)
      : sql.raw("");
    const result = await db.execute(sql`
      SELECT
        d.name as department_name,
        COUNT(t.id)::int as total_tickets,
        COUNT(CASE WHEN t.status IN ('closed','resolved') THEN 1 END)::int as resolved,
        COUNT(CASE WHEN t.status = 'open' THEN 1 END)::int as open_tickets
      FROM departments d
      LEFT JOIN tickets t ON t.department_id = d.id AND t.company_id = ${companyId}
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
      WHERE d.company_id = ${companyId}
        ${deptFilter}
      GROUP BY d.name
      ORDER BY total_tickets DESC
    `);
    return result.rows as any[];
  }

  if (reportType === "sla") {
    if (scope.role === "agent") return [];
    const deptFilter = scope.role === "supervisor" && scope.department_id
      ? sql.raw(` AND t.department_id = ${scope.department_id}`)
      : sql.raw("");
    const result = await db.execute(sql`
      SELECT
        COALESCE(d.name, 'غير محدد') as department_name,
        COUNT(t.id)::int as total,
        COUNT(CASE WHEN t.closed_at <= t.sla_deadline THEN 1 END)::int as met,
        COUNT(CASE WHEN t.closed_at > t.sla_deadline OR (t.sla_deadline < NOW() AND t.closed_at IS NULL) THEN 1 END)::int as breached
      FROM tickets t
      LEFT JOIN departments d ON t.department_id = d.id
      WHERE t.company_id = ${companyId}
        AND t.sla_deadline IS NOT NULL
        AND t.created_at >= ${dateFrom} AND t.created_at <= ${dateTo}
        ${deptFilter}
      GROUP BY d.name
      ORDER BY total DESC
    `);
    return result.rows as any[];
  }

  return [];
}

function sanitizeCsvValue(val: string): string {
  const dangerous = ["=", "+", "-", "@", "\t", "\r"];
  if (dangerous.some(c => val.startsWith(c))) {
    return "'" + val;
  }
  return val;
}

function createAttachment(rows: any[], filename: string, format: string) {
  if (format === "xlsx") {
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Report");
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    return {
      filename: `${filename}.xlsx`,
      content: Buffer.from(buf),
      contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  }

  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  const csvLines = [
    "\uFEFF" + headers.join(","),
    ...rows.map(r => headers.map(h => {
      const raw = r[h] == null ? "" : String(r[h]);
      const val = sanitizeCsvValue(raw);
      return val.includes(",") || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
    }).join(","))
  ];
  return {
    filename: `${filename}.csv`,
    content: Buffer.from(csvLines.join("\n"), "utf-8"),
    contentType: "text/csv",
  };
}

async function processSchedule(schedule: any) {
  const mailer = getTransporter();
  if (!mailer) {
    console.log(`[ReportScheduler] SMTP not configured, skipping schedule ${schedule.id}: ${schedule.name}`);
    return;
  }

  const scope = await resolveCreatorScope(schedule.created_by, schedule.company_id);
  if (!scope) {
    console.log(`[ReportScheduler] Creator user ${schedule.created_by} not found, skipping schedule ${schedule.id}`);
    return;
  }

  const validEmails = await validateRecipients(schedule.recipients, schedule.company_id);
  if (validEmails.length === 0) {
    console.log(`[ReportScheduler] No valid company recipients for schedule ${schedule.id}`);
    return;
  }

  try {
    const rows = await generateReportData(schedule.company_id, schedule.report_type, schedule.filters, scope);
    if (rows.length === 0) {
      console.log(`[ReportScheduler] No data for schedule ${schedule.id}`);
      return;
    }

    const attachment = createAttachment(rows, `report_${schedule.report_type}_${new Date().toISOString().split("T")[0]}`, schedule.format || "csv");

    await mailer.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: validEmails.join(", "),
      subject: `Melen HelpDesk - ${schedule.name}`,
      text: `التقرير المجدول: ${schedule.name}\nالنوع: ${schedule.report_type}\nالتاريخ: ${new Date().toLocaleDateString("ar-SA")}`,
      attachments: [attachment],
    });

    await db.update(scheduledReports)
      .set({ last_sent_at: new Date(), updated_at: new Date() })
      .where(eq(scheduledReports.id, schedule.id));

    console.log(`[ReportScheduler] Sent schedule ${schedule.id} (${schedule.name}) to ${validEmails.join(", ")}`);
  } catch (err: any) {
    console.error(`[ReportScheduler] Error processing schedule ${schedule.id}:`, err.message);
  }
}

function shouldRun(schedule: string, lastSent: Date | null): boolean {
  const now = new Date();
  if (!lastSent) return true;

  const diff = now.getTime() - lastSent.getTime();
  const hours = diff / (1000 * 60 * 60);

  if (schedule === "daily" && hours >= 23) return true;
  if (schedule === "weekly" && hours >= 167) return true;
  if (schedule === "monthly" && hours >= 719) return true;

  return false;
}

export function startReportScheduler() {
  cron.schedule("0 8 * * *", async () => {
    console.log("[ReportScheduler] Running scheduled reports check...");
    try {
      const schedules = await db.select().from(scheduledReports)
        .where(eq(scheduledReports.enabled, true));

      for (const schedule of schedules) {
        if (shouldRun(schedule.schedule, schedule.last_sent_at)) {
          await processSchedule(schedule);
        }
      }
    } catch (err: any) {
      console.error("[ReportScheduler] Error:", err.message);
    }
  });

  console.log("[ReportScheduler] Cron scheduler started (runs daily at 08:00)");
}
