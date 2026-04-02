/**
 * يحدّث مفتاح Gemini المشفّر لشركة واحدة (افتراضي company_id=1).
 * الاستخدام من جذر المشروع:
 *   corepack pnpm exec tsx artifacts/api-server/src/scripts/set-gemini-key.ts "AIza..."
 */
import { readFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { db } from "@workspace/db";
import { aiProviderConfigs } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { encryptApiKey } from "../services/ai-router";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootEnv = path.resolve(__dirname, "../../../../.env");
if (existsSync(rootEnv)) {
  for (const line of readFileSync(rootEnv, "utf8").split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (process.env[k] === undefined) process.env[k] = v;
  }
}

const key = process.argv[2]?.trim();
if (!key?.startsWith("AIza")) {
  console.error("Usage: tsx set-gemini-key.ts <GEMINI_API_KEY>");
  process.exit(1);
}

if (!process.env.JWT_SECRET) {
  console.error("JWT_SECRET missing (load .env from project root).");
  process.exit(1);
}

const companyId = Number(process.env.GEMINI_COMPANY_ID ?? "1") || 1;
const enc = encryptApiKey(key);

const [existing] = await db
  .select()
  .from(aiProviderConfigs)
  .where(and(eq(aiProviderConfigs.company_id, companyId), eq(aiProviderConfigs.provider, "gemini")));

if (existing) {
  await db
    .update(aiProviderConfigs)
    .set({ api_key_encrypted: enc, is_enabled: true, updated_at: new Date() })
    .where(eq(aiProviderConfigs.id, existing.id));
} else {
  await db.insert(aiProviderConfigs).values({
    company_id: companyId,
    provider: "gemini",
    api_key_encrypted: enc,
    is_enabled: true,
  });
}

console.log(`OK: Gemini key saved (encrypted) for company_id=${companyId}`);
process.exit(0);
