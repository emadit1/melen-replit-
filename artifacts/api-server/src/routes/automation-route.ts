import { Router } from "express";
import { db } from "@workspace/db";
import { automationRules, tickets, users, notifications, notes, settings } from "@workspace/db";
import { eq, and, sql, lt, isNull, isNotNull, ne, desc, asc } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";
import { getElapsedBusinessHours, type BusinessHoursConfig } from "../utils/business-hours";

interface TicketRow {
  id: number;
  ticket_number: number;
  assigned_to: number | null;
  department_id: number | null;
  sla_deadline: string | null;
  created_at: string;
  customer_phone: string | null;
  hours_left?: number;
  total_hours?: number;
}

interface UserRow {
  id: number;
}

interface RuleConditions {
  hours_idle?: number;
  days_idle?: number;
  hours_no_response?: number;
  priority?: string;
  warning_percent?: number;
}

interface RuleActions {
  message?: string;
  add_note?: string;
}

interface RuleResult {
  rule: string;
  affected: number;
  error?: string;
}

const router = Router();

router.get("/automation/rules", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const rules = await db.select().from(automationRules)
      .where(eq(automationRules.company_id, companyId))
      .orderBy(asc(automationRules.priority));
    return res.json({ rules });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/automation/rules", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body =
      req.body != null && typeof req.body === "object" ? req.body : {};
    const { name: rawName, description, trigger_type: rawTrigger, conditions, actions, enabled, priority } =
      body as Record<string, unknown>;

    const name = typeof rawName === "string" ? rawName.trim() : "";
    const trigger_type = typeof rawTrigger === "string" ? rawTrigger.trim() : "";
    if (!name || !trigger_type) {
      return res.status(400).json({
        message:
          "الاسم ونوع المحفز مطلوبان. أرسل JSON في Body مع Header: Content-Type: application/json",
      });
    }

    const validTriggers = [
      "ticket_created", "ticket_updated", "ticket_idle", "ticket_no_customer_reply",
      "sla_warning", "sla_breached", "customer_reply_after_close", "new_customer",
      "round_robin", "escalation"
    ];
    if (!validTriggers.includes(trigger_type)) {
      return res.status(400).json({ message: `نوع المحفز غير صالح. الخيارات: ${validTriggers.join(", ")}` });
    }

    const [created] = await db.insert(automationRules).values({
      company_id: companyId,
      name,
      description: typeof description === "string" ? description : null,
      trigger_type,
      conditions: (conditions && typeof conditions === "object" ? conditions : {}) as Record<string, unknown>,
      actions: (actions && typeof actions === "object" ? actions : {}) as Record<string, unknown>,
      enabled: enabled !== false,
      priority: typeof priority === "number" && Number.isFinite(priority) ? priority : 0,
      created_by: req.user!.id,
    }).returning();

    return res.status(201).json(created);
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/automation/rules/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = parseInt(req.params.id as string);

    const [existing] = await db.select().from(automationRules)
      .where(and(eq(automationRules.id, id), eq(automationRules.company_id, companyId)));

    if (!existing) return res.status(404).json({ message: "القاعدة غير موجودة" });

    const updates: Record<string, unknown> = { updated_at: new Date() };
    if (req.body.name !== undefined) updates.name = req.body.name;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.trigger_type !== undefined) updates.trigger_type = req.body.trigger_type;
    if (req.body.conditions !== undefined) updates.conditions = req.body.conditions;
    if (req.body.actions !== undefined) updates.actions = req.body.actions;
    if (req.body.enabled !== undefined) updates.enabled = req.body.enabled;
    if (req.body.priority !== undefined) updates.priority = req.body.priority;

    const [updated] = await db.update(automationRules).set(updates)
      .where(eq(automationRules.id, id)).returning();

    return res.json(updated);
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.delete("/automation/rules/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = parseInt(req.params.id as string);

    const [existing] = await db.select().from(automationRules)
      .where(and(eq(automationRules.id, id), eq(automationRules.company_id, companyId)));

    if (!existing) return res.status(404).json({ message: "القاعدة غير موجودة" });

    await db.delete(automationRules).where(eq(automationRules.id, id));
    return res.json({ message: "تم حذف القاعدة" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.get("/automation/templates", authMiddleware, requireRole("admin", "supervisor"), async (_req, res) => {
  const templates = [
    {
      id: "round_robin",
      name: "توزيع تلقائي (Round Robin)",
      description: "توزيع التذاكر الجديدة بالتساوي على الوكلاء المتاحين",
      trigger_type: "round_robin",
      conditions: {},
      actions: { type: "assign_round_robin" },
    },
    {
      id: "auto_close",
      name: "إغلاق تلقائي",
      description: "إغلاق التذاكر إذا لم يرد الزبون خلال عدد أيام محدد",
      trigger_type: "ticket_no_customer_reply",
      conditions: { days_idle: 7 },
      actions: { type: "close_ticket", add_note: "تم الإغلاق تلقائياً لعدم رد الزبون" },
    },
    {
      id: "auto_reopen",
      name: "إعادة فتح تلقائي",
      description: "إعادة فتح التذكرة إذا رد الزبون بعد الإغلاق",
      trigger_type: "customer_reply_after_close",
      conditions: {},
      actions: { type: "reopen_ticket" },
    },
    {
      id: "welcome_message",
      name: "رسالة ترحيب",
      description: "إرسال رسالة ترحيب تلقائية للزبون الجديد",
      trigger_type: "new_customer",
      conditions: {},
      actions: { type: "send_welcome", message: "مرحباً بك! فريقنا سيساعدك في أقرب وقت." },
    },
    {
      id: "idle_reminder",
      name: "تذكير الوكيل",
      description: "تنبيه الوكيل إذا لم يحدّث التذكرة خلال ساعات محددة",
      trigger_type: "ticket_idle",
      conditions: { hours_idle: 4 },
      actions: { type: "notify_agent", message: "تذكرة بحاجة لمتابعتك" },
    },
    {
      id: "escalation",
      name: "تصعيد للمشرف",
      description: "إشعار المشرف إذا لم يرد الوكيل على تذكرة عاجلة",
      trigger_type: "escalation",
      conditions: { priority: "urgent", hours_no_response: 2 },
      actions: { type: "notify_supervisor", message: "تذكرة عاجلة بدون رد" },
    },
    {
      id: "sla_warning",
      name: "تحذير SLA",
      description: "إشعار قبل انتهاء وقت SLA بنسبة محددة",
      trigger_type: "sla_warning",
      conditions: { warning_percent: 80 },
      actions: { type: "notify_agent", message: "وقت SLA يقترب من الانتهاء" },
    },
  ];
  return res.json({ templates });
});

router.post("/automation/run", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const results = await runAutomationRules(companyId);
    return res.json({ message: "تم تشغيل الأتمتة", results });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export async function runAutomationRules(companyId: number) {
  const rules = await db.select().from(automationRules)
    .where(and(eq(automationRules.company_id, companyId), eq(automationRules.enabled, true)))
    .orderBy(asc(automationRules.priority));

  const [companySettings] = await db.select().from(settings).where(eq(settings.company_id, companyId));
  const businessHoursConfig: BusinessHoursConfig | null = companySettings?.sla_business_hours_only ? {
    start: companySettings.business_hours_start || "09:00",
    end: companySettings.business_hours_end || "17:00",
    days: companySettings.business_days ? JSON.parse(companySettings.business_days) : [0, 1, 2, 3, 4],
  } : null;

  const results: RuleResult[] = [];

  for (const rule of rules) {
    try {
      const actions = rule.actions as RuleActions;
      const conditions = rule.conditions as RuleConditions;

      if (rule.trigger_type === "ticket_idle") {
        const hoursIdle = conditions.hours_idle || 4;
        const cutoff = new Date(Date.now() - hoursIdle * 60 * 60 * 1000);

        const idleTickets = await db.execute(sql`
          SELECT t.id, t.ticket_number, t.assigned_to FROM tickets t
          WHERE t.company_id = ${companyId}
            AND t.status NOT IN ('closed', 'resolved')
            AND t.updated_at < ${cutoff}
            AND t.assigned_to IS NOT NULL
        `);

        for (const t of idleTickets.rows as unknown as TicketRow[]) {
          if (!t.assigned_to) continue;
          await db.insert(notifications).values({
            company_id: companyId,
            user_id: t.assigned_to,
            type: "reminder",
            title: "تذكير بتذكرة",
            body: actions.message || `التذكرة #${t.ticket_number} بحاجة لمتابعتك`,
            ticket_id: t.id,
          });
        }
        results.push({ rule: rule.name, affected: (idleTickets.rows as unknown as TicketRow[]).length });
      }

      if (rule.trigger_type === "ticket_no_customer_reply") {
        const daysIdle = conditions.days_idle || 7;
        const cutoff = new Date(Date.now() - daysIdle * 24 * 60 * 60 * 1000);

        const staleTickets = await db.execute(sql`
          SELECT t.id, t.ticket_number FROM tickets t
          WHERE t.company_id = ${companyId}
            AND t.status NOT IN ('closed', 'resolved')
            AND NOT EXISTS (
              SELECT 1 FROM notes n
              WHERE n.ticket_id = t.id
                AND n.type = 'public'
                AND n.author_id IS NULL
                AND n.created_at > ${cutoff}
            )
            AND t.created_at < ${cutoff}
        `);

        for (const t of staleTickets.rows as unknown as TicketRow[]) {
          await db.execute(sql`
            UPDATE tickets SET status = 'closed', closed_at = NOW(), updated_at = NOW()
            WHERE id = ${t.id}
          `);
          if (actions.add_note) {
            await db.insert(notes).values({
              company_id: companyId,
              ticket_id: t.id,
              author_name: "النظام",
              content: actions.add_note,
              type: "internal",
            });
          }
        }
        results.push({ rule: rule.name, affected: (staleTickets.rows as unknown as TicketRow[]).length });
      }

      if (rule.trigger_type === "escalation") {
        const hoursNoResponse = conditions.hours_no_response || 2;
        const priority = conditions.priority || "urgent";
        const cutoff = new Date(Date.now() - hoursNoResponse * 60 * 60 * 1000);

        const urgentTickets = await db.execute(sql`
          SELECT t.id, t.ticket_number, t.department_id FROM tickets t
          WHERE t.company_id = ${companyId}
            AND t.priority = ${priority}
            AND t.status NOT IN ('closed', 'resolved')
            AND t.created_at < ${cutoff}
            AND NOT EXISTS (
              SELECT 1 FROM notes n WHERE n.ticket_id = t.id AND n.author_id IS NOT NULL
            )
        `);

        for (const t of urgentTickets.rows as unknown as TicketRow[]) {
          const supervisors = await db.execute(sql`
            SELECT id FROM users
            WHERE company_id = ${companyId}
              AND role = 'supervisor'
              AND (department_id = ${t.department_id} OR ${t.department_id} IS NULL)
              AND is_active = true
          `);

          for (const sup of supervisors.rows as unknown as UserRow[]) {
            await db.insert(notifications).values({
              company_id: companyId,
              user_id: sup.id,
              type: "escalation",
              title: "تصعيد تذكرة عاجلة",
              body: actions.message || `التذكرة #${t.ticket_number} بحاجة لاهتمام فوري`,
              ticket_id: t.id,
            });
          }
        }
        results.push({ rule: rule.name, affected: (urgentTickets.rows as unknown as TicketRow[]).length });
      }

      if (rule.trigger_type === "sla_warning") {
        const warningPercent = conditions.warning_percent || 80;
        const slaTickets = await db.execute(sql`
          SELECT t.id, t.ticket_number, t.assigned_to, t.sla_deadline, t.created_at,
            EXTRACT(EPOCH FROM (t.sla_deadline - NOW())) / 3600 as hours_left,
            EXTRACT(EPOCH FROM (t.sla_deadline - t.created_at)) / 3600 as total_hours
          FROM tickets t
          WHERE t.company_id = ${companyId}
            AND t.status NOT IN ('closed', 'resolved')
            AND t.sla_deadline IS NOT NULL
            AND t.sla_deadline > NOW()
        `);

        for (const t of slaTickets.rows as unknown as TicketRow[]) {
          let percentUsed: number;

          if (businessHoursConfig && t.sla_deadline) {
            const totalBizHours = getElapsedBusinessHours(
              new Date(t.created_at),
              new Date(t.sla_deadline),
              businessHoursConfig
            );
            const elapsedBizHours = getElapsedBusinessHours(
              new Date(t.created_at),
              new Date(),
              businessHoursConfig
            );
            percentUsed = totalBizHours > 0 ? (elapsedBizHours / totalBizHours) * 100 : 0;
          } else {
            const totalH = t.total_hours ?? 0;
            const leftH = t.hours_left ?? 0;
            const elapsed = totalH - leftH;
            percentUsed = totalH > 0 ? (elapsed / totalH) * 100 : 0;
          }

          if (percentUsed >= warningPercent && t.assigned_to) {
            await db.insert(notifications).values({
              company_id: companyId,
              user_id: t.assigned_to,
              type: "sla_warning",
              title: "تحذير SLA",
              body: actions.message || `التذكرة #${t.ticket_number} - وقت SLA يقترب من الانتهاء (${Math.round(t.hours_left ?? 0)} ساعة متبقية)`,
              ticket_id: t.id,
            });
          }
        }
        results.push({ rule: rule.name, affected: (slaTickets.rows as unknown as TicketRow[]).length });
      }

      if (rule.trigger_type === "round_robin") {
        const unassigned = await db.execute(sql`
          SELECT id, ticket_number FROM tickets
          WHERE company_id = ${companyId}
            AND status NOT IN ('closed', 'resolved')
            AND assigned_to IS NULL
          ORDER BY created_at ASC
        `);

        const activeAgents = await db.execute(sql`
          SELECT id FROM users
          WHERE company_id = ${companyId}
            AND is_active = true
            AND role IN ('agent', 'supervisor')
          ORDER BY id
        `);

        const agents = activeAgents.rows as unknown as UserRow[];
        if (agents.length > 0) {
          const ticketRows = unassigned.rows as unknown as TicketRow[];
          const cursorResult = await db.execute(sql`
            SELECT round_robin_cursor FROM settings WHERE company_id = ${companyId}
          `);
          let cursor = ((cursorResult.rows?.[0] as unknown as { round_robin_cursor: number | null })?.round_robin_cursor) || 0;
          for (let i = 0; i < ticketRows.length; i++) {
            const agentIndex = (cursor + i) % agents.length;
            const agent = agents[agentIndex];
            await db.execute(sql`
              UPDATE tickets SET assigned_to = ${agent.id}, updated_at = NOW()
              WHERE id = ${ticketRows[i].id}
            `);
          }
          const newCursor = (cursor + ticketRows.length) % agents.length;
          await db.execute(sql`
            UPDATE settings SET round_robin_cursor = ${newCursor} WHERE company_id = ${companyId}
          `);
          results.push({ rule: rule.name, affected: ticketRows.length });
        } else {
          results.push({ rule: rule.name, affected: 0 });
        }
      }

      if (rule.trigger_type === "new_customer") {
        const recentTickets = await db.execute(sql`
          SELECT t.id, t.ticket_number, t.customer_phone, t.company_id FROM tickets t
          WHERE t.company_id = ${companyId}
            AND t.created_at > NOW() - INTERVAL '15 minutes'
            AND NOT EXISTS (
              SELECT 1 FROM tickets t2
              WHERE t2.company_id = t.company_id
                AND t2.customer_phone = t.customer_phone
                AND t2.id < t.id
            )
        `);

        for (const t of recentTickets.rows as unknown as TicketRow[]) {
          const welcomeMsg = actions.message || "مرحباً بك! فريقنا سيساعدك في أقرب وقت.";
          await db.insert(notes).values({
            company_id: companyId,
            ticket_id: t.id,
            author_name: "النظام",
            content: welcomeMsg,
            type: "public",
          });
        }
        results.push({ rule: rule.name, affected: (recentTickets.rows as unknown as TicketRow[]).length });
      }

      if (rule.trigger_type === "customer_reply_after_close") {
        const reopenedTickets = await db.execute(sql`
          SELECT t.id, t.ticket_number FROM tickets t
          WHERE t.company_id = ${companyId}
            AND t.status IN ('closed', 'resolved')
            AND EXISTS (
              SELECT 1 FROM notes n
              WHERE n.ticket_id = t.id
                AND n.author_id IS NULL
                AND n.created_at > COALESCE(t.closed_at, t.updated_at)
            )
        `);

        for (const t of reopenedTickets.rows as unknown as TicketRow[]) {
          await db.execute(sql`
            UPDATE tickets SET status = 'open', closed_at = NULL, updated_at = NOW()
            WHERE id = ${t.id}
          `);
          await db.insert(notes).values({
            company_id: companyId,
            ticket_id: t.id,
            author_name: "النظام",
            content: "تم إعادة فتح التذكرة تلقائياً بعد رد الزبون",
            type: "internal",
          });
        }
        results.push({ rule: rule.name, affected: (reopenedTickets.rows as unknown as TicketRow[]).length });
      }

      if (rule.trigger_type === "sla_breached") {
        const breachedTickets = await db.execute(sql`
          SELECT t.id, t.ticket_number, t.assigned_to, t.department_id FROM tickets t
          WHERE t.company_id = ${companyId}
            AND t.status NOT IN ('closed', 'resolved')
            AND t.sla_deadline IS NOT NULL
            AND t.sla_deadline < NOW()
        `);

        for (const t of breachedTickets.rows as unknown as TicketRow[]) {
          const supervisors = await db.execute(sql`
            SELECT id FROM users
            WHERE company_id = ${companyId}
              AND role IN ('supervisor', 'admin')
              AND is_active = true
          `);
          for (const sup of supervisors.rows as unknown as UserRow[]) {
            await db.insert(notifications).values({
              company_id: companyId,
              user_id: sup.id,
              type: "sla_breach",
              title: "تجاوز SLA",
              body: `التذكرة #${t.ticket_number} تجاوزت وقت SLA المحدد`,
              ticket_id: t.id,
            });
          }
        }
        results.push({ rule: rule.name, affected: (breachedTickets.rows as unknown as TicketRow[]).length });
      }

    } catch (err: unknown) {
      results.push({ rule: rule.name, affected: 0, error: err instanceof Error ? err.message : String(err) });
    }
  }

  return results;
}

export default router;
