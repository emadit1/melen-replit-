import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { departments, users, tickets } from "@workspace/db";
import { eq, and, count, sql } from "drizzle-orm";
import { CreateDepartmentBody, UpdateDepartmentBody } from "@workspace/api-zod";
import { authMiddleware, requireRole } from "../middleware/auth";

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
    const body = CreateDepartmentBody.parse(req.body);

    const [dept] = await db.insert(departments).values({
      company_id: companyId,
      name: body.name,
      icon: body.icon || null,
      color: body.color || null,
      description: body.description || null,
      permissions: body.permissions || null,
    }).returning();

    return res.status(201).json({
      ...dept,
      members_count: 0,
      tickets_count: 0,
      created_at: dept.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.patch("/departments/:id", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;
    const body = UpdateDepartmentBody.parse(req.body);

    const updateData: any = {};
    if (body.name !== undefined) updateData.name = body.name;
    if (body.icon !== undefined) updateData.icon = body.icon;
    if (body.color !== undefined) updateData.color = body.color;
    if (body.description !== undefined) updateData.description = body.description;
    if (body.permissions !== undefined) updateData.permissions = body.permissions;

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
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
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
