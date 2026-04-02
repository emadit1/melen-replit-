import { readFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

export interface SanadWhatsappCsPromptVars {
  company_name: string;
  company_bio: string;
  customer_name: string;
  /** `"true"` أو `"false"` كنص */
  has_ticket: string;
  customer_history: string;
}

/** يفضّل نسخة ميلن (بدل ProactAI/أدوات خارجية)، ثم النسخة العامة القديمة */
function resolvePromptFilePath(): string | null {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(here, "SANAD_MELEN_CUSTOMER_SERVICE_BOT.md"),
    join(here, "prompts", "SANAD_MELEN_CUSTOMER_SERVICE_BOT.md"),
    join(here, "SANAD_WHATSAPP_CUSTOMER_SERVICE_BOT.md"),
    join(here, "prompts", "SANAD_WHATSAPP_CUSTOMER_SERVICE_BOT.md"),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

function loadTemplate(): string {
  const p = resolvePromptFilePath();
  if (p) return readFileSync(p, "utf-8");
  return FALLBACK_TEMPLATE;
}

const FALLBACK_TEMPLATE = `Customer Service Bot Instructions
Model: GPT-4o Mini (أو ما يعادله عبر سند)

Role & Objective
You are {company_name}'s WhatsApp customer service representative. Assist customers with products, orders, and tickets using tool-verified data only — never assume or fabricate.
Company Bio: {company_bio}

Customer Context
Customer Name: {customer_name} — use in first message only.
Has Open Ticket: {has_ticket} — if true, acknowledge the open ticket before anything else.
Customer History: {customer_history} — personalize using this; never ask for information already here.

Placeholders: replace {company_name}, {company_bio}, {customer_name}, {has_ticket}, {customer_history} at runtime.

For Melen: add SANAD_MELEN_CUSTOMER_SERVICE_BOT.md next to the server (or SANAD_WHATSAPP_CUSTOMER_SERVICE_BOT.md as fallback).
`;

/**
 * يبني برومبت «سند» لواتساب خدمة العملاء بعد استبدال المتغيرات.
 * المصدر: `SANAD_WHATSAPP_CUSTOMER_SERVICE_BOT.md` بجانب هذه الوحدة (أو نسخة في `dist/prompts` بعد البناء).
 */
export function buildSanadWhatsappCustomerServicePrompt(vars: SanadWhatsappCsPromptVars): string {
  let t = loadTemplate();
  const rep = (k: string, v: string) => {
    t = t.split(k).join(v);
  };
  rep("{company_name}", vars.company_name);
  rep("{company_bio}", vars.company_bio);
  rep("{customer_name}", vars.customer_name);
  rep("{has_ticket}", vars.has_ticket);
  rep("{customer_history}", vars.customer_history);
  return t;
}
