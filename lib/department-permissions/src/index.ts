/**
 * كتالوج صلاحيات الأقسام — مصدر واحد للواجهة والـ API.
 * المستخدمون بدور admin يتجاوزون هذه القائمة ويملكون كل الصلاحيات.
 */

export type DepartmentPermissionId = (typeof ALL_DEPARTMENT_PERMISSION_IDS)[number];

export const ALL_DEPARTMENT_PERMISSION_IDS = [
  "dashboard:view",
  "tickets:view",
  "tickets:create",
  "tickets:edit",
  "tickets:delete",
  "tickets:assign",
  "inbox:view",
  "inbox:reply",
  "copilot:use",
  "departments:view",
  "departments:manage",
  "users:view",
  "users:manage",
  "knowledge:view",
  "knowledge:manage",
  "ai_dashboard:view",
  "reports:view",
  "reports:export",
  "automation:view",
  "automation:manage",
  "integrations:view",
  "integrations:manage",
  "ai_settings:view",
  "ai_settings:manage",
  "settings:view",
  "settings:manage",
] as const;

const ID_SET = new Set<string>(ALL_DEPARTMENT_PERMISSION_IDS);

export type PermissionGroup = {
  id: string;
  labelAr: string;
  items: { id: DepartmentPermissionId; labelAr: string }[];
};

/** مجموعات لعرضها في نموذج القسم (عربي) */
export const DEPARTMENT_PERMISSION_GROUPS: PermissionGroup[] = [
  {
    id: "core",
    labelAr: "أساسي",
    items: [
      { id: "dashboard:view", labelAr: "عرض لوحة التحكم" },
    ],
  },
  {
    id: "tickets",
    labelAr: "التذاكر",
    items: [
      { id: "tickets:view", labelAr: "عرض التذاكر" },
      { id: "tickets:create", labelAr: "إنشاء تذاكر" },
      { id: "tickets:edit", labelAr: "تعديل التذاكر" },
      { id: "tickets:delete", labelAr: "حذف التذاكر" },
      { id: "tickets:assign", labelAr: "إسناد التذاكر" },
    ],
  },
  {
    id: "inbox",
    labelAr: "صندوق الوارد",
    items: [
      { id: "inbox:view", labelAr: "عرض المحادثات" },
      { id: "inbox:reply", labelAr: "الرد على المحادثات" },
    ],
  },
  {
    id: "copilot",
    labelAr: "المساعد الذكي",
    items: [{ id: "copilot:use", labelAr: "استخدام المساعد سند" }],
  },
  {
    id: "org",
    labelAr: "الهيكل والمستخدمون",
    items: [
      { id: "departments:view", labelAr: "عرض الأقسام" },
      { id: "departments:manage", labelAr: "إدارة الأقسام (إنشاء/تعديل/حذف)" },
      { id: "users:view", labelAr: "عرض المستخدمين" },
      { id: "users:manage", labelAr: "إدارة المستخدمين" },
    ],
  },
  {
    id: "knowledge",
    labelAr: "قاعدة المعرفة",
    items: [
      { id: "knowledge:view", labelAr: "عرض المقالات" },
      { id: "knowledge:manage", labelAr: "إدارة المقالات" },
    ],
  },
  {
    id: "ai",
    labelAr: "الذكاء والتحليلات",
    items: [
      { id: "ai_dashboard:view", labelAr: "تتبع الذكاء الاصطناعي" },
      { id: "reports:view", labelAr: "عرض التقارير" },
      { id: "reports:export", labelAr: "تصدير التقارير" },
      { id: "automation:view", labelAr: "عرض الأتمتة" },
      { id: "automation:manage", labelAr: "إدارة الأتمتة" },
      { id: "ai_settings:view", labelAr: "عرض إعدادات الذكاء" },
      { id: "ai_settings:manage", labelAr: "تعديل إعدادات الذكاء" },
    ],
  },
  {
    id: "integrations",
    labelAr: "التكاملات والإعدادات",
    items: [
      { id: "integrations:view", labelAr: "عرض التكاملات" },
      { id: "integrations:manage", labelAr: "إدارة التكاملات" },
      { id: "settings:view", labelAr: "عرض إعدادات النظام" },
      { id: "settings:manage", labelAr: "تعديل إعدادات النظام" },
    ],
  },
];

/** ربط مسار الواجهة بأقل صلاحية مطلوبة لإظهار الرابط */
export const NAV_HREF_MIN_PERMISSION: Record<string, DepartmentPermissionId> = {
  "/": "dashboard:view",
  "/tickets": "tickets:view",
  "/inbox": "inbox:view",
  "/copilot": "copilot:use",
  "/departments": "departments:view",
  "/users": "users:view",
  "/knowledge-base": "knowledge:view",
  "/ai-dashboard": "ai_dashboard:view",
  "/reports": "reports:view",
  "/automation": "automation:view",
  "/integrations": "integrations:view",
  "/ai-settings": "ai_settings:view",
  "/settings": "settings:view",
};

export function allDepartmentPermissionIds(): DepartmentPermissionId[] {
  return [...ALL_DEPARTMENT_PERMISSION_IDS];
}

/** يحافظ على الترتيب المعروف ويزيل المجهول */
export function normalizeDepartmentPermissions(input: unknown): string[] | null {
  if (input === undefined) return null;
  if (input === null) return null;
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const x of input) {
    if (typeof x === "string" && ID_SET.has(x) && !out.includes(x)) out.push(x);
  }
  return out;
}

/**
 * صلاحيات فعّالة لعرض الواجهة: المدير = الكل؛ غياب/عدم ضبط صلاحيات القسم (null) = كل الصلاحيات (توافق مع البيانات القديمة).
 */
export function effectiveDepartmentPermissionSet(
  userRole: string,
  departmentPermissions: unknown,
): Set<DepartmentPermissionId> {
  const all = new Set<DepartmentPermissionId>(ALL_DEPARTMENT_PERMISSION_IDS);
  if (userRole === "admin") return all;

  if (departmentPermissions === null || departmentPermissions === undefined) return all;

  if (Array.isArray(departmentPermissions)) {
    const normalized = normalizeDepartmentPermissions(departmentPermissions);
    if (normalized === null) return new Set();
    return new Set(normalized as DepartmentPermissionId[]);
  }

  return all;
}

export function canAccessNavHref(
  userRole: string,
  departmentPermissions: unknown,
  href: string,
): boolean {
  const base = href.split("?")[0] || "/";
  const required = NAV_HREF_MIN_PERMISSION[base];
  if (!required) return true;
  const set = effectiveDepartmentPermissionSet(userRole, departmentPermissions);
  return set.has(required);
}
