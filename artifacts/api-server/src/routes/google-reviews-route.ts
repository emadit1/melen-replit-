import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { settings, settingsGooglePlacePartial } from "@workspace/db";
import { eq } from "drizzle-orm";
import { authMiddleware, requireRole } from "../middleware/auth";

const router: IRouter = Router();

router.get("/google-reviews", authMiddleware, async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const [companySettings] = await db.select().from(settings).where(eq(settings.company_id, companyId));

    const placeId = companySettings?.google_place_id;
    if (!placeId) {
      return res.json({ reviews: [], average_rating: 0, total_reviews: 0, configured: false });
    }

    const apiKey = process.env.GOOGLE_PLACES_API_KEY;
    if (!apiKey) {
      return res.json({ reviews: [], average_rating: 0, total_reviews: 0, configured: true, error: "مفتاح Google API غير مُعَد" });
    }

    const response = await fetch(
      `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=reviews,rating,user_ratings_total&language=ar&key=${apiKey}`
    );

    if (!response.ok) {
      return res.status(response.status).json({ message: "خطأ في جلب التقييمات من Google" });
    }

    const data = (await response.json()) as Record<string, any>;
    const result = data.result || {};

    return res.json({
      reviews: (result.reviews || []).map((r: any) => ({
        author_name: r.author_name,
        rating: r.rating,
        text: r.text,
        time: r.time,
        relative_time: r.relative_time_description,
        profile_photo: r.profile_photo_url,
      })),
      average_rating: result.rating || 0,
      total_reviews: result.user_ratings_total || 0,
      configured: true,
    });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

router.patch("/google-reviews/settings", authMiddleware, requireRole("admin"), async (req, res) => {
  try {
    const companyId = req.user!.company_id;
    const { google_place_id } = req.body;

    await db.update(settings)
      .set({ google_place_id, updated_at: new Date() })
      .where(eq(settings.company_id, companyId));

    return res.json({ message: "تم حفظ إعدادات Google Reviews" });
  } catch (e: any) {
    return res.status(500).json({ message: e.message });
  }
});

export default router;
