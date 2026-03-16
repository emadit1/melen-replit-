import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { knowledgeBaseArticles, knowledgeBaseFiles } from "@workspace/db";
import { eq, and, desc } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

router.get("/knowledge-base/articles", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const articles = await db
      .select()
      .from(knowledgeBaseArticles)
      .where(eq(knowledgeBaseArticles.company_id, companyId))
      .orderBy(desc(knowledgeBaseArticles.updated_at));

    return res.json(articles.map((a) => ({
      ...a,
      created_at: a.created_at.toISOString(),
      updated_at: a.updated_at.toISOString(),
    })));
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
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
      created_at: article.created_at.toISOString(),
      updated_at: article.updated_at.toISOString(),
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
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
      created_at: updated.created_at.toISOString(),
      updated_at: updated.updated_at.toISOString(),
    });
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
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
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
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

    return res.json(files.map((f) => ({
      ...f,
      content_text: undefined,
      created_at: f.created_at.toISOString(),
    })));
  } catch (e: unknown) {
    return res.status(500).json({ message: "حدث خطأ في معالجة الطلب" });
  }
});

export default router;
