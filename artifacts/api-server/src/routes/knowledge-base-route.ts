import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { knowledgeBaseArticles, knowledgeBaseFiles } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

function toIsoSafe(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number") {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}

function kbErrorPayload(e: unknown, defaultAr: string): { message: string; detail?: string } {
  const raw = e instanceof Error ? e.message : String(e);
  const code = e && typeof e === "object" && "code" in e ? String((e as { code?: string }).code) : "";
  const missingTable =
    code === "42P01" ||
    raw.includes("does not exist") ||
    raw.includes("relation") && raw.includes("knowledge_base");
  if (missingTable) {
    return {
      message:
        "جدول قاعدة المعرفة غير موجود. من جذر المشروع نفّذ: corepack pnpm --filter @workspace/db push",
    };
  }
  if (process.env.NODE_ENV !== "production") {
    return { message: defaultAr, detail: raw };
  }
  return { message: defaultAr };
}

router.get("/knowledge-base/articles", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const articles = await db
      .select()
      .from(knowledgeBaseArticles)
      .where(eq(knowledgeBaseArticles.company_id, companyId))
      .orderBy(desc(knowledgeBaseArticles.updated_at));

    return res.json(
      articles.map((a) => ({
        ...a,
        created_at: toIsoSafe(a.created_at),
        updated_at: toIsoSafe(a.updated_at),
      })),
    );
  } catch (e: unknown) {
    console.error("[knowledge-base/articles GET]", e);
    return res.status(500).json(kbErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.post("/knowledge-base/articles", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { title, content, category, is_published } = req.body;

    const [article] = await db.insert(knowledgeBaseArticles).values({
      company_id: companyId,
      title,
      content,
      category: category || null,
      is_published: is_published ?? true,
      created_by: req.user!.id,
    }).returning();

    return res.status(201).json({
      ...article,
      created_at: toIsoSafe(article.created_at),
      updated_at: toIsoSafe(article.updated_at),
    });
  } catch (e: unknown) {
    console.error("[knowledge-base/articles POST]", e);
    return res.status(500).json(kbErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.patch("/knowledge-base/articles/:id", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = parseInt(req.params.id as string);
    const { title, content, category, is_published } = req.body;

    const updateData: Record<string, unknown> = { updated_at: new Date() };
    if (title !== undefined) updateData.title = title;
    if (content !== undefined) updateData.content = content;
    if (category !== undefined) updateData.category = category;
    if (is_published !== undefined) updateData.is_published = is_published;

    const [updated] = await db
      .update(knowledgeBaseArticles)
      .set(updateData)
      .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.company_id, companyId)))
      .returning();

    if (!updated) return res.status(404).json({ message: "المقال غير موجود" });

    return res.json({
      ...updated,
      created_at: toIsoSafe(updated.created_at),
      updated_at: toIsoSafe(updated.updated_at),
    });
  } catch (e: unknown) {
    console.error("[knowledge-base/articles PATCH]", e);
    return res.status(500).json(kbErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.delete("/knowledge-base/articles/:id", authMiddleware, requireRole("admin", "supervisor"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const id = parseInt(req.params.id as string);

    const [deleted] = await db
      .delete(knowledgeBaseArticles)
      .where(and(eq(knowledgeBaseArticles.id, id), eq(knowledgeBaseArticles.company_id, companyId)))
      .returning();

    if (!deleted) return res.status(404).json({ message: "المقال غير موجود" });

    return res.json({ message: "تم حذف المقال" });
  } catch (e: unknown) {
    console.error("[knowledge-base/articles DELETE]", e);
    return res.status(500).json(kbErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

router.get("/knowledge-base/files", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const files = await db
      .select()
      .from(knowledgeBaseFiles)
      .where(eq(knowledgeBaseFiles.company_id, companyId))
      .orderBy(desc(knowledgeBaseFiles.created_at));

    return res.json(
      files.map((f) => ({
        ...f,
        content_text: undefined,
        created_at: toIsoSafe(f.created_at),
      })),
    );
  } catch (e: unknown) {
    console.error("[knowledge-base/files GET]", e);
    return res.status(500).json(kbErrorPayload(e, "حدث خطأ في معالجة الطلب"));
  }
});

export default router;
