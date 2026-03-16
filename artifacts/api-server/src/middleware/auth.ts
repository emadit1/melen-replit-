import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { db } from "@workspace/db";
import { users } from "@workspace/db";
import { eq, and } from "drizzle-orm";

const _jwtSecret = process.env.JWT_SECRET;
if (!_jwtSecret) {
  throw new Error("JWT_SECRET environment variable is required");
}
const JWT_SECRET: string = _jwtSecret;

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
