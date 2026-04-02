import { db } from "@workspace/db";
import { settings } from "@workspace/db";
import { eq } from "drizzle-orm";

export const SALLA_ADMIN_API = "https://api.salla.dev/admin/v2";

export async function getSallaAccessToken(companyId: number): Promise<string | null> {
  const [row] = await db.select().from(settings).where(eq(settings.company_id, companyId));
  return row?.salla_token || process.env.SALLA_TOKEN || null;
}

export async function readSallaErrorBody(res: Response): Promise<string> {
  const text = await res.text();
  try {
    const j = JSON.parse(text) as Record<string, unknown>;
    const msg =
      (typeof j.message === "string" && j.message) ||
      (j.error && typeof (j.error as { message?: string }).message === "string"
        ? (j.error as { message: string }).message
        : null);
    return msg || text.slice(0, 500);
  } catch {
    return text.slice(0, 500) || `HTTP ${res.status}`;
  }
}

type SallaGetResult =
  | { ok: true; json: Record<string, unknown> }
  | { ok: false; status: number; detail: string };

/**
 * طلب GET موحّد لـ Salla Admin API — يعيد JSON كاملاً (يحتوي عادةً `data`).
 */
export async function sallaAdminGet(
  companyId: number,
  path: string,
  searchParams?: Record<string, string | number | undefined>,
): Promise<SallaGetResult> {
  const token = await getSallaAccessToken(companyId);
  if (!token) {
    return { ok: false, status: 400, detail: "رمز سلة غير مُعَد" };
  }
  const url = new URL(SALLA_ADMIN_API + path);
  if (searchParams) {
    for (const [k, v] of Object.entries(searchParams)) {
      if (v !== undefined && v !== "") url.searchParams.set(k, String(v));
    }
  }
  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) {
    const detail = await readSallaErrorBody(response);
    return { ok: false, status: response.status, detail };
  }
  const json = (await response.json()) as Record<string, unknown>;
  return { ok: true, json };
}
