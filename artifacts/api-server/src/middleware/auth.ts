import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { db } from "@workspace/db";
import { users } from "@workspace/db";
import { eq, and } from "drizzle-orm";

function resolveJwtSecret(): string {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv && fromEnv.length >= 16) {
    return fromEnv;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "JWT_SECRET must be set to a string of at least 16 characters in production",
    );
  }
  // eslint-disable-next-line no-console -- intentional dev warning
  console.warn(
    "[auth] JWT_SECRET not set or too short; using insecure development default. Set JWT_SECRET in .env for real deployments.",
  );
  return "dev-only-jwt-secret-min16";
}

const JWT_SECRET: string = resolveJwtSecret();

export interface AuthUser {
  id: number;
  company_id: number;
  full_name: string;
  email: string;
  role: string;
  department_id: number | null;
  phone_visible: boolean;
  dark_mode: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function generateToken(user: AuthUser): string {
  return jwt.sign(
    { id: user.id, company_id: user.company_id, role: user.role },
    JWT_SECRET,
    { expiresIn: "8h" }
  );
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "غير مصرح - يرجى تسجيل الدخول" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as unknown as { id: number; company_id: number; role: string };
    const [user] = await db
      .select()
      .from(users)
      .where(and(eq(users.id, decoded.id), eq(users.is_active, true)));

    if (!user) {
      return res.status(401).json({ message: "المستخدم غير موجود أو معطل" });
    }

    req.user = {
      id: user.id,
      company_id: user.company_id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      department_id: user.department_id,
      phone_visible: user.phone_visible,
      dark_mode: user.dark_mode,
    };
    return next();
  } catch {
    return res.status(401).json({ message: "جلسة منتهية - يرجى تسجيل الدخول مجدداً" });
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ message: "غير مصرح" });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "ليس لديك صلاحية لهذا الإجراء" });
    }
    return next();
  };
}

export function apiKeyMiddleware(requiredPermission: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer mk_")) {
      return next();
    }

    const rawKey = authHeader.split(" ")[1];
    try {
      const crypto = await import("crypto");
      const keyHash = crypto.createHash("sha256").update(rawKey).digest("hex");

      const { apiKeys } = await import("@workspace/db");
      const [key] = await db
        .select()
        .from(apiKeys)
        .where(and(eq(apiKeys.key_hash, keyHash), eq(apiKeys.enabled, true)));

      if (!key) {
        return res.status(401).json({ message: "مفتاح API غير صالح أو معطل" });
      }

      if (key.expires_at && new Date(key.expires_at) < new Date()) {
        return res.status(401).json({ message: "مفتاح API منتهي الصلاحية" });
      }

      const perms = (key.permissions as string[]) || [];
      if (!perms.includes(requiredPermission)) {
        return res.status(403).json({ message: `صلاحية مطلوبة: ${requiredPermission}` });
      }

      await db
        .update(apiKeys)
        .set({ last_used_at: new Date() })
        .where(eq(apiKeys.id, key.id));

      req.user = {
        id: key.created_by || 0,
        company_id: key.company_id,
        full_name: `API:${key.name}`,
        email: "",
        role: "api",
        department_id: null,
        phone_visible: false,
        dark_mode: false,
      };

      return next();
    } catch {
      return res.status(401).json({ message: "خطأ في التحقق من مفتاح API" });
    }
  };
}

export function authOrApiKey(requiredPermission: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer mk_")) {
      return apiKeyMiddleware(requiredPermission)(req, res, next);
    }
    return authMiddleware(req, res, next);
  };
}
