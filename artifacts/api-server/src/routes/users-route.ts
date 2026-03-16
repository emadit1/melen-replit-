import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { users, departments, auditLogs } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { CreateUserBody, UpdateUserBody } from "@workspace/api-zod";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

router.get("/users", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { role, department_id } = req.query;

    let conditions: any[] = [eq(users.company_id, companyId)];
    if (role) conditions.push(eq(users.role, role as string));
    if (department_id) conditions.push(eq(users.department_id, parseInt(department_id as string)));

    const userRows = await db
      .select({
        id: users.id,
        full_name: users.full_name,
        email: users.email,
        role: users.role,
        department_id: users.department_id,
        department_name: departments.name,
        avatar_url: users.avatar_url,
        is_active: users.is_active,
        phone_visible: users.phone_visible,
        dark_mode: users.dark_mode,
        created_at: users.created_at,
      })
      .from(users)
      .leftJoin(departments, eq(users.department_id, departments.id))
      .where(and(...conditions));

    return res.json(userRows.map(u => ({
      ...u,
      created_at: u.created_at.toISOString(),
    })));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/users", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = CreateUserBody.parse(req.body);

    const existing = await db.select().from(users).where(and(eq(users.email, body.email), eq(users.company_id, companyId)));
    if (existing.length > 0) {
      return res.status(400).json({ message: "البريد مسجل مسبقاً" });
    }

    const password_hash = await bcrypt.hash(body.password, 10);

    const [user] = await db.insert(users).values({
      company_id: companyId,
      full_name: body.full_name,
      email: body.email,
      password_hash,
      role: body.role,
      department_id: body.department_id || null,
      avatar_url: body.avatar_url || null,
      phone_visible: body.phone_visible ?? true,
    }).returning();

    await db.insert(auditLogs).values({
      company_id: companyId,
      user_id: req.user!.id,
      action: "user_created",
      details: `إنشاء مستخدم: ${body.full_name}`,
    });

    return res.status(201).json({
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      department_id: user.department_id,
      avatar_url: user.avatar_url,
      is_active: user.is_active,
      phone_visible: user.phone_visible,
      dark_mode: user.dark_mode,
      created_at: user.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.get("/users/:id", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;

    const [user] = await db
      .select({
        id: users.id,
        full_name: users.full_name,
        email: users.email,
        role: users.role,
        department_id: users.department_id,
        department_name: departments.name,
        avatar_url: users.avatar_url,
        is_active: users.is_active,
        phone_visible: users.phone_visible,
        dark_mode: users.dark_mode,
        created_at: users.created_at,
      })
      .from(users)
      .leftJoin(departments, eq(users.department_id, departments.id))
      .where(and(eq(users.id, id), eq(users.company_id, companyId)));

    if (!user) return res.status(404).json({ message: "المستخدم غير موجود" });
    return res.json({ ...user, created_at: user.created_at.toISOString() });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/users/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;
    const body = UpdateUserBody.parse(req.body);

    const updateData: any = {};
    if (body.full_name !== undefined) updateData.full_name = body.full_name;
    if (body.email !== undefined) updateData.email = body.email;
    if (body.role !== undefined) updateData.role = body.role;
    if (body.department_id !== undefined) updateData.department_id = body.department_id;
    if (body.avatar_url !== undefined) updateData.avatar_url = body.avatar_url;
    if (body.is_active !== undefined) updateData.is_active = body.is_active;
    if (body.phone_visible !== undefined) updateData.phone_visible = body.phone_visible;
    if (body.dark_mode !== undefined) updateData.dark_mode = body.dark_mode;
    if (body.password) updateData.password_hash = await bcrypt.hash(body.password, 10);

    const [updated] = await db
      .update(users)
      .set(updateData)
      .where(and(eq(users.id, id), eq(users.company_id, companyId)))
      .returning();

    if (!updated) return res.status(404).json({ message: "المستخدم غير موجود" });

    return res.json({
      id: updated.id,
      full_name: updated.full_name,
      email: updated.email,
      role: updated.role,
      department_id: updated.department_id,
      avatar_url: updated.avatar_url,
      is_active: updated.is_active,
      phone_visible: updated.phone_visible,
      dark_mode: updated.dark_mode,
      created_at: updated.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.delete("/users/:id", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;

    if (id === req.user!.id) {
      return res.status(400).json({ message: "لا يمكن حذف حسابك" });
    }

    const [deleted] = await db
      .delete(users)
      .where(and(eq(users.id, id), eq(users.company_id, companyId)))
      .returning();

    if (!deleted) return res.status(404).json({ message: "المستخدم غير موجود" });
    return res.json({ message: "تم حذف المستخدم" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
