import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { users, companies, settings, departments } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { LoginBody, GoogleLoginBody } from "@workspace/api-zod";
import { authMiddleware, generateToken } from "../middleware/auth";

const router: IRouter = Router();

function toIsoString(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

async function getSessionUserPayload(userId: number) {
  const [row] = await db
    .select({
      id: users.id,
      full_name: users.full_name,
      email: users.email,
      role: users.role,
      department_id: users.department_id,
      avatar_url: users.avatar_url,
      is_active: users.is_active,
      phone_visible: users.phone_visible,
      dark_mode: users.dark_mode,
      created_at: users.created_at,
      company_id: users.company_id,
      department_permissions: departments.permissions,
    })
    .from(users)
    .leftJoin(departments, eq(users.department_id, departments.id))
    .where(eq(users.id, userId));

  if (!row) return null;

  const [company] = await db.select().from(companies).where(eq(companies.id, row.company_id));

  return {
    id: row.id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    department_id: row.department_id,
    avatar_url: row.avatar_url,
    is_active: row.is_active,
    phone_visible: row.phone_visible ?? true,
    dark_mode: row.dark_mode ?? false,
    company_slug: company?.slug || "melen",
    created_at: toIsoString(row.created_at),
    department_permissions: row.department_permissions ?? null,
  };
}

/** المتصفح يفتح الروابط بـ GET — تسجيل الدخول فعلياً بـ POST فقط */
router.get("/auth/login", (_req, res) => {
  res.status(405).setHeader("Allow", "POST").json({
    message:
      "تسجيل الدخول يتم بـ POST فقط (ليس بفتح الرابط في المتصفح). استخدم شاشة الدخول في التطبيق أو أرسل JSON يحتوي email و password.",
    example: "curl -X POST http://127.0.0.1:8080/api/auth/login -H \"Content-Type: application/json\" -d \"{\\\"email\\\":\\\"...\\\",\\\"password\\\":\\\"...\\\"}\"",
  });
});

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
      phone_visible: user.phone_visible ?? true,
      dark_mode: user.dark_mode ?? false,
    });

    const sessionUser = await getSessionUserPayload(user.id);
    if (!sessionUser) {
      return res.status(401).json({ message: "البريد أو كلمة المرور غير صحيحة" });
    }

    return res.json({
      user: sessionUser,
      token,
    });
  } catch (e: any) {
    const raw =
      typeof e?.message === "string" ? e.message : "خطأ في التحقق من البيانات";
    const code = e?.code as string | undefined;
    const isMissingTable =
      code === "42P01" ||
      raw.includes("does not exist") ||
      raw.includes("relation");
    if (isMissingTable) {
      return res.status(503).json({
        message:
          "جداول قاعدة البيانات غير جاهزة. من جذر المشروع نفّذ: pnpm --filter @workspace/db push",
      });
    }
    return res.status(400).json({ message: raw });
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
    const payload = await getSessionUserPayload(user.id);
    if (!payload) return res.status(404).json({ message: "المستخدم غير موجود" });
    return res.json(payload);
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/auth/logout", authMiddleware, (_req, res) => {
  return res.json({ message: "تم تسجيل الخروج بنجاح" });
});

function slugFromCompanyName(name: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9\u0600-\u06ff-]/gi, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  if (base.length > 0) return base.slice(0, 120);
  return `company-${Date.now()}`;
}

router.get("/auth/setup", (_req, res) => {
  res.status(405).setHeader("Allow", "POST").json({
    message:
      "الإعداد الأولي يتم بـ POST فقط. افتح صفحة /setup في الواجهة أو أرسل JSON (company_name, full_name, email, password).",
  });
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
      slug: slugFromCompanyName(String(company_name)),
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
      phone_visible: user.phone_visible ?? true,
      dark_mode: user.dark_mode ?? false,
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
        phone_visible: user.phone_visible ?? true,
        dark_mode: user.dark_mode ?? false,
        created_at: toIsoString(user.created_at),
      },
      token,
    });
  } catch (e: any) {
    const code = e?.code as string | undefined;
    const raw = typeof e?.message === "string" ? e.message : "";
    if (code === "42P01" || raw.includes("does not exist") || raw.includes("relation")) {
      return res.status(503).json({
        message:
          "جداول قاعدة البيانات غير موجودة. من جذر المشروع نفّذ: pnpm --filter @workspace/db push",
      });
    }
    if (code === "23505") {
      return res.status(400).json({
        message: "تعارض بيانات (مكرر). إن كان لديك شركة بالفعل، استخدم تسجيل الدخول وليس الإعداد.",
      });
    }
    if (code === "ECONNREFUSED" || code === "ENOTFOUND") {
      return res.status(503).json({
        message: "تعذر الاتصال بقاعدة البيانات — راجع DATABASE_URL",
      });
    }
    const msg =
      raw ||
      "فشل إعداد النظام — تأكد من تشغيل PostgreSQL وتطبيق الجداول (pnpm --filter @workspace/db push)";
    return res.status(500).json({ message: msg });
  }
});

export default router;
