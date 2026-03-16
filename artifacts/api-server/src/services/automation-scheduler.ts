import cron from "node-cron";
import { db } from "@workspace/db";
import { companies } from "@workspace/db";
import { runAutomationRules } from "../routes/automation-route";

export function startAutomationScheduler() {
  cron.schedule("*/15 * * * *", async () => {
    console.log("[AutomationScheduler] Running automation rules...");
    try {
      const allCompanies = await db.select().from(companies);
      for (const company of allCompanies) {
        try {
          const results = await runAutomationRules(company.id);
          const affected = results.reduce((sum: number, r: any) => sum + (r.affected || 0), 0);
          if (affected > 0) {
            console.log(`[AutomationScheduler] Company ${company.id}: ${affected} actions taken`);
          }
        } catch (err: any) {
          console.error(`[AutomationScheduler] Company ${company.id} error:`, err.message);
        }
      }
    } catch (err: any) {
      console.error("[AutomationScheduler] Error:", err.message);
    }
  });

  console.log("[AutomationScheduler] Started (runs every 15 minutes)");
}
