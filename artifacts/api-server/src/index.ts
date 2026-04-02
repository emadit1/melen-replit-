import "./load-env";
import { sql } from "drizzle-orm";
import { db, companies } from "@workspace/db";
import app from "./app";
import { startReportScheduler } from "./services/report-scheduler";
import { startAutomationScheduler } from "./services/automation-scheduler";
import { startEmailPoller } from "./services/email-poller";
import { seedWaMessages } from "./scripts/seed-wa-messages";

const rawPort = process.env["PORT"] ?? "8080";
const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

/** يطابق lib/db/sql/add_company_profile_column.sql — بدون هذا العمود تفشل استعلامات سند/الإعدادات */
async function ensureSettingsCompanyProfileColumn(): Promise<void> {
  try {
    await db.execute(
      sql`ALTER TABLE settings ADD COLUMN IF NOT EXISTS company_profile text`,
    );
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[schema] settings.company_profile:", msg.slice(0, 400));
  }
}

await ensureSettingsCompanyProfileColumn();

app.listen(port, async () => {
  console.log(`Server listening on port ${port}`);
  try {
    await db.select({ id: companies.id }).from(companies).limit(1);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(
      "\n[database] ❌ فشل الاتصال بجدول companies — غالباً الجداول غير مُنشأة بعد.\n" +
        "   نفّذ من جذر المشروع (نفس DATABASE_URL الذي يستخدمه الـ API):\n" +
        "   corepack pnpm --filter @workspace/db push\n",
    );
    console.error("   التفاصيل:", msg.slice(0, 500));
  }
  startReportScheduler();
  startAutomationScheduler();
  startEmailPoller();

  if (process.env.NODE_ENV !== "production") {
    seedWaMessages(1).catch((e) =>
      console.warn("[Seed] wa_messages seed failed:", e instanceof Error ? e.message : e),
    );
  }
});
