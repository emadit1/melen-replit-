import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { cannedResponses } from "@workspace/db";
import { eq, and, or } from "drizzle-orm";
import { CreateCannedResponseBody } from "@workspace/api-zod";
import { authMiddleware } from "../middleware/auth";

const router: IRouter = Router();

router.get("/canned-responses", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const userId = req.user!.id;

    const rows = await db
      .select()
      .from(cannedResponses)
      .where(and(
        eq(cannedResponses.company_id, companyId),
        or(eq(cannedResponses.is_shared, true), eq(cannedResponses.created_by, userId))
      ));

    return res.json(rows.map(r => ({
      ...r,
      created_at: r.created_at.toISOString(),
    })));
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.post("/canned-responses", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const body = CreateCannedResponseBody.parse(req.body);

    const [cr] = await db.insert(cannedResponses).values({
      company_id: companyId,
      title: body.title,
      content: body.content,
      category: body.category || null,
      is_shared: body.is_shared ?? true,
      created_by: req.user!.id,
    }).returning();

    return res.status(201).json({
      ...cr,
      created_at: cr.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.patch("/canned-responses/:id", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;
    const body = CreateCannedResponseBody.parse(req.body);

    const [updated] = await db
      .update(cannedResponses)
      .set({
        title: body.title,
        content: body.content,
        category: body.category || null,
        is_shared: body.is_shared ?? true,
      })
      .where(and(eq(cannedResponses.id, id), eq(cannedResponses.company_id, companyId)))
      .returning();

    if (!updated) return res.status(404).json({ message: "الرد غير موجود" });

    return res.json({
      ...updated,
      created_at: updated.created_at.toISOString(),
    });
  } catch (e: any) {
    return res.status(400).json({ message: e.message });
  }
});

router.delete("/canned-responses/:id", authMiddleware, async (req, res) => {
  try {
    const id = parseInt(req.params.id as string);
    const companyId = req.user!.company_id;

    const [deleted] = await db
      .delete(cannedResponses)
      .where(and(eq(cannedResponses.id, id), eq(cannedResponses.company_id, companyId)))
      .returning();

    if (!deleted) return res.status(404).json({ message: "الرد غير موجود" });
    return res.json({ message: "تم حذف الرد الجاهز" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
