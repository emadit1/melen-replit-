import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { departments } from "@workspace/db";
import { eq, and, sql } from "drizzle-orm";
import { allDepartmentPermissionIds, normalizeDepartmentPermissions } from "@workspace/department-permissions";
import { authMiddleware, requireRole } from "../middleware/auth";

/** بدون Zod — يقبل مصفوفة أو كائناً قديماً؛ يمنع أي تعارض مع مخططات قديمة في الحزم */
function parsePermissionsRaw(raw: unknown): string[] | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (Array.isArray(raw)) {
    return raw.filter((x): x is string => typeof x === "string");
  }
  if (typeof raw === "object") {
    return Object.keys(raw as Record<string, unknown>);
  }
  return undefined;
}

function parseCreateBody(body: unknown):
  | { ok: true; value: { name: string; icon?: string; color?: string; description?: string; permissions?: string[] } }
  | { ok: false; message: string } {
  if (body === undefined || body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: "جسم الطلب غير صالح" };
  }
  const b = body as Record<string, unknown>;
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (!name) {
    return { ok: false, message: "اسم القسم مطلوب" };
  }
  return {
    ok: true,
    value: {
      name,
      icon: typeof b.icon === "string" ? b.icon : undefined,
      color: typeof b.color === "string" ? b.color : undefined,
      description: typeof b.description === "string" ? b.description : undefined,
      permissions: parsePermissionsRaw(b.permissions),
    },
  };
}

function parseUpdateBody(body: unknown):
  | {
      ok: true;
      value: { name?: string; icon?: string; color?: string; description?: string; permissions?: string[] };
    }
  | { ok: false; message: string } {
  if (body === undefined || body === null || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, message: "جسم الطلب غير صالح" };
  }
  const b = body as Record<string, unknown>;
  return {
    ok: true,
    value: {
      name: typeof b.name === "string" ? b.name : undefined,
      icon: typeof b.icon === "string" ? b.icon : undefined,
      color: typeof b.color === "string" ? b.color : undefined,
      description: typeof b.description === "string" ? b.description : undefined,
      permissions: parsePermissionsRaw(b.permissions),
    },
  };
}

const router: IRouter = Router();

router.get("/departments", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;

    const deptRows = await db
      .select({
        id: departments.id,
        name: departments.name,
        icon: departments.icon,
        color: departments.color,
        description: departments.description,
        permissions: departments.permissions,
        created_at: departments.created_at,
        members_count: sql<number>`(SELECT COUNT(*) FROM users WHERE users.department_id = departments.id)::int`,
        tickets_count: sql<number>`(SELECT COUNT(*) FROM tickets WHERE tickets.department_id = departments.id)::int`,
      })
      .from(departments)
      .where(eq(departments.company_id, companyId));

    return res.json(deptRows.map(d => ({
      ...d,
      created_at: d.created_at.toISOString(),
    })));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/departments", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const parsed = parseCreateBody(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ message: parsed.message });
    }
    const body = parsed.value;

    const permissions =
      body.permissions !== undefined
        ? (normalizeDepartmentPermissions(body.permissions) ?? [])
        : allDepartmentPermissionIds();

    const [dept] = await db.insert(departments).values({
      company_id: companyId,
      name: body.name,
      icon: body.icon || null,
      color: body.color || null,
      description: body.description || null,
      permissions,
    }).returning();

    return res.status(201).json({
      ...dept,
      members_count: 0,
      tickets_count: 0,
      created_at: dept.created_at.toISOString(),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(400).json({ message: msg });
  }
});

router.patch("/departments/:id", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;
    const parsed = parseUpdateBody(req.body);
    if (!parsed.ok) {
      return res.status(400).json({ message: parsed.message });
    }
    const body = parsed.value;

    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) updateData.name = body.name;
    if (body.icon !== undefined) updateData.icon = body.icon;
    if (body.color !== undefined) updateData.color = body.color;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.permissions !== undefined) {
      updateData.permissions = normalizeDepartmentPermissions(body.permissions) ?? [];
    }

    const [updated] = await db
      .update(departments)
      .set(updateData)
      .where(and(eq(departments.id, id), eq(departments.company_id, companyId)))
      .returning();

    if (!updated) return res.status(404).json({ message: "القسم غير موجود" });

    return res.json({
      ...updated,
      created_at: updated.created_at.toISOString(),
    });
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    return res.status(400).json({ message: msg });
  }
});

router.delete("/departments/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;

    const [deleted] = await db
      .delete(departments)
      .where(and(eq(departments.id, id), eq(departments.company_id, companyId)))
      .returning();

    if (!deleted) return res.status(404).json({ message: "القسم غير موجود" });
    return res.json({ message: "تم حذف القسم" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
