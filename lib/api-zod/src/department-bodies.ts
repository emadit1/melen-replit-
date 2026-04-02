import { z } from "zod";

const permissionsInput = z.preprocess((val) => {
  if (val === undefined || val === null) return undefined;
  if (Array.isArray(val)) return val.filter((x): x is string => typeof x === "string");
  if (typeof val === "object") {
    return Object.keys(val as Record<string, unknown>);
  }
  return val;
}, z.array(z.string()).optional());

/**
 * جسم إنشاء/تحديث القسم — مصفوفة معرفات؛ يُقبل أيضاً كائناً قديماً { id: true }.
 */
export const CreateDepartmentBody = z.object({
  name: z.string(),
  icon: z.string().optional(),
  color: z.string().optional(),
  description: z.string().optional(),
  permissions: permissionsInput,
});

export const UpdateDepartmentBody = z.object({
  name: z.string().optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
  description: z.string().optional(),
  permissions: permissionsInput,
});
