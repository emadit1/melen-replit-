import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { users, companies, settings } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { LoginBody, GoogleLoginBody } from "@workspace/api-zod";
import { authMiddleware, generateToken } from "../middleware/auth";

const router: IRouter = Router();

router.post("/auth/login", async (req, res) => {
  try {
    const body = LoginBody.parse(req.body);
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.email, body.email), eq(users.is_active, true)));

    if (!user || !user.password_hash) {
      return res.status(401).json({ message: "البريد أو كلمة المرور غير صحيحة" });
    }

    const valid = await bcrypt.compare(body.password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ message: "البريد أو كلمة المرور غير صحيحة" });
    }

    const token = generateToken({
      id: user.id,
      company_id: user.company_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      department_id: user.department_id,
      phone_visible: user.phone_visible,
      dark_mode: user.dark_mode,
    });

    return res.json({
      user: {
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
      },
      token,
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.post("/auth/google", async (req, res) => {
  try {
    const body = GoogleLoginBody.parse(req.body);
    return res.status(501).json({ message: "Google login not yet configured - use email/password" });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.get("/auth/me", authMiddleware, async (req, res) => {
  try {
    const user = req.user!;
    const [fullUser] = await db.select().from(users).where(eq(users.id, user.id));
    if (!fullUser) return res.status(404).json({ message: "المستخدم غير موجود" });

    const [company] = await db.select().from(companies).where(eq(companies.id, fullUser.company_id));

    return res.json({
      id: fullUser.id,
      full_name: fullUser.full_name,
      email: fullUser.email,
      role: fullUser.role,
      department_id: fullUser.department_id,
      avatar_url: fullUser.avatar_url,
      is_active: fullUser.is_active,
      phone_visible: fullUser.phone_visible,
      dark_mode: fullUser.dark_mode,
      company_slug: company?.slug || "melen",
      created_at: fullUser.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/auth/logout", authMiddleware, (_req, res) => {
  return res.json({ message: "تم تسجيل الخروج بنجاح" });
});

router.post("/auth/setup", async (req, res) => {
  try {
    const { company_name, full_name, email, password } = req.body;
    if (!company_name || !full_name || !email || !password) {
      return res.status(400).json({ message: "جميع الحقول مطلوبة" });
    }

    const existingCompanies = await db.select().from(companies);
    if (existingCompanies.length > 0) {
      return res.status(400).json({ message: "النظام مُعَد مسبقاً" });
    }

    const [company] = await db.insert(companies).values({
      name: company_name,
      slug: company_name.toLowerCase().replace(/\s+/g, "-"),
    }).returning();

    const password_hash = await bcrypt.hash(password, 10);
    const [user] = await db.insert(users).values({
      company_id: company.id,
      full_name,
      email,
      password_hash,
      role: "admin",
    }).returning();

    await db.insert(settings).values({
      company_id: company.id,
      brand_name: company_name,
    });

    const token = generateToken({
      id: user.id,
      company_id: user.company_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      department_id: user.department_id,
      phone_visible: user.phone_visible,
      dark_mode: user.dark_mode,
    });

    return res.json({
      user: {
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
      },
      token,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
