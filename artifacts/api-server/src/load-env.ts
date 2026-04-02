/**
 * تحميل `.env` من جذر المشروع قبل باقي الوحدات.
 * يكتشف جذر الريبو بملف `pnpm-workspace.yaml` (لا يعتمد فقط على `../../../` لأنه يفشل مع `dist/` أو cwd مختلف).
 */
import { readFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const AI_ENV_KEYS = new Set([
  "XAI_API_KEY",
  "GROK_API_KEY",
  "GROQ_API_KEY",
  "GROQ_MODEL",
  "AI_INTEGRATIONS_GEMINI_API_KEY",
  "AI_INTEGRATIONS_DEEPSEEK_API_KEY",
  "AI_INTEGRATIONS_ANTHROPIC_API_KEY",
  "COPILOT_USE_GEMINI",
  "SANAD_USE_GEMINI",
  "COPILOT_GEMINI_MODEL",
  "COPILOT_USE_CLAUDE",
  "SANAD_USE_CLAUDE",
  "COPILOT_PROVIDER",
  "COPILOT_CLAUDE_MODEL",
]);

function parseEnvLines(raw: string, setEnv: (k: string, v: string) => void): void {
  const text = raw.replace(/^\uFEFF/, "");
  for (const line of text.split(/\r?\n/)) {
    let t = line.trim();
    if (!t || t.startsWith("#")) continue;
    if (t.toLowerCase().startsWith("export ")) {
      t = t.slice(7).trim();
    }
    const i = t.indexOf("=");
    if (i === -1) continue;
    const k = t.slice(0, i).trim().replace(/\r/g, "");
    let v = t.slice(i + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    setEnv(k, v);
  }
}

function applyEnvFile(filePath: string): void {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, "utf8");
  parseEnvLines(raw, (k, v) => {
    if (AI_ENV_KEYS.has(k)) {
      process.env[k] = v;
    } else if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  });
}

/** أول مجلد يحتوي pnpm-workspace.yaml عند الصعود من startDir */
function findWorkspaceRootFrom(startDir: string): string | null {
  let dir = path.resolve(startDir);
  for (let i = 0; i < 14; i++) {
    if (existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * ترتيب التحميل: ملفات .env من cwd للأعلى أولاً، ثم جذر المشروع المكتشف — الأخير يطغى على مفاتيح AI.
 */
function collectEnvFilePaths(): string[] {
  const ordered: string[] = [];
  const seen = new Set<string>();
  const push = (p: string) => {
    const n = path.normalize(p);
    if (seen.has(n)) return;
    seen.add(n);
    ordered.push(p);
  };

  let cwd = path.resolve(process.cwd());
  for (let i = 0; i < 10; i++) {
    push(path.join(cwd, ".env"));
    const parent = path.dirname(cwd);
    if (parent === cwd) break;
    cwd = parent;
  }

  const ws = findWorkspaceRootFrom(__dirname);
  if (ws) {
    push(path.join(ws, ".env"));
  }

  return ordered;
}

/** إعادة قراءة كل ملفات .env المعروفة — تُستدعى قبل اختيار مفتاح سند/Grok */
export function refreshAiEnvFromDisk(): void {
  for (const p of collectEnvFilePaths()) {
    applyEnvFile(p);
  }
  const gq = process.env.GROQ_API_KEY?.trim();
  if (gq?.startsWith("gsk_") && !process.env.XAI_API_KEY?.trim()) {
    process.env.XAI_API_KEY = gq;
  }
}

/**
 * يقرأ مفتاح Groq (gsk_) مباشرة من محتوى الملفات — احتياط إذا فشل تعبئة process.env
 * (ترميز، مسار، أو متغير نظام يفرغ القيمة).
 */
export function extractGroqGskFromEnvFiles(): string | null {
  let last: string | null = null;
  for (const p of collectEnvFilePaths()) {
    if (!existsSync(p)) continue;
    let raw: string;
    try {
      raw = readFileSync(p, "utf8");
    } catch {
      continue;
    }
    for (const line of raw.split(/\r?\n/)) {
      let t = line.trim();
      if (!t || t.startsWith("#")) continue;
      if (t.toLowerCase().startsWith("export ")) t = t.slice(7).trim();
      const m = t.match(/^(GROQ_API_KEY|XAI_API_KEY|GROK_API_KEY)\s*=\s*(.*)$/i);
      if (!m) continue;
      let v = m[2].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      v = v.replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
      if (v.toLowerCase().startsWith("gsk_")) last = v;
    }
  }
  return last;
}

refreshAiEnvFromDisk();
