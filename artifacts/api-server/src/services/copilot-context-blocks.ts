export function clipContextPrompt(input: string, maxChars = 48_000): string {
  if (!input) return "";
  if (input.length <= maxChars) return input;
  return input.slice(input.length - maxChars);
}

/**
 * كتلة معرفة إضافية لسند داخل لوحة ميلن.
 * نُبقيها فارغة بشكل آمن لو لا توجد قاعدة معرفة مهيئة.
 */
export async function getCopilotKnowledgeBlock(_companyId: number): Promise<string> {
  return "";
}

