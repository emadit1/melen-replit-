import { sallaAdminGet } from "./salla-api";

const MAX_BLOCK_CHARS = 18_000;
const DEFAULT_PER_PAGE = 40;

function truncateBlock(s: string): string {
  if (s.length <= MAX_BLOCK_CHARS) return s;
  return `${s.slice(0, MAX_BLOCK_CHARS - 80)}\n\n[… تم اختصار كتالوج سلة في السياق — للتفاصيل استخدم لوحة سلة أو واجهة الـ API]`;
}

function str(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return "";
}

/** استخراج كائن سعر من الحقل أو الاسم البديل camelCase (بعض استجابات سلة) */
function fromPriceObject(o: unknown): string | null {
  if (!o || typeof o !== "object") return null;
  const x = o as { amount?: unknown; currency?: string };
  if (x.amount == null && x.amount !== 0) return null;
  if (x.amount === "") return null;
  const cur = str(x.currency) || "SAR";
  return `${x.amount} ${cur}`;
}

/** سلة أحياناً ترجع `price` رقماً أو `scoped_prices` — وليس دائماً {amount,currency} */
function scalarOrScopedPrice(p: Record<string, unknown>): string | null {
  const cur = () => str(p.currency) || "SAR";
  if (typeof p.price === "number" && !Number.isNaN(p.price)) return `${p.price} ${cur()}`;
  if (typeof p.price === "string" && /[\d٠-٩]/.test(p.price)) return p.price.trim();
  const sp = p.scoped_prices;
  const tryScope = (o: Record<string, unknown>) => {
    if (typeof o.price === "number") return `${o.price} ${str(o.currency) || "SAR"}`;
    if (typeof o.sale_price === "number") return `${o.sale_price} ${str(o.currency) || "SAR"}`;
    return null;
  };
  if (sp && typeof sp === "object" && !Array.isArray(sp)) {
    const r = tryScope(sp as Record<string, unknown>);
    if (r) return r;
  }
  if (Array.isArray(sp) && sp.length) {
    for (const row of sp) {
      if (row && typeof row === "object") {
        const r = tryScope(row as Record<string, unknown>);
        if (r) return r;
      }
    }
  }
  return null;
}

function rootProductPrice(p: Record<string, unknown>): string | null {
  /** `starting_price` في الوثائق كائن {amount, currency} لمنتجات بخيارات */
  const startObj = fromPriceObject(p.starting_price ?? p.startingPrice);
  return (
    fromPriceObject(p.taxed_price ?? p.taxedPrice) ||
    fromPriceObject(p.price) ||
    scalarOrScopedPrice(p) ||
    fromPriceObject(p.sale_price ?? p.salePrice) ||
    fromPriceObject(p.regular_price ?? p.regularPrice) ||
    fromPriceObject(p.pre_tax_price ?? p.preTaxPrice) ||
    startObj ||
    (typeof p.starting_price === "number"
      ? `يبدأ من ${p.starting_price} ${str(p.currency) || "SAR"} (خيارات/متغيرات)`
      : null) ||
    (typeof p.starting_price === "string" && p.starting_price ? str(p.starting_price) : null)
  );
}

/**
 * منتجات بخيارات (مقاس، لون، …): السعر والمخزون غالباً على `skus[]` وليس على جذر المنتج.
 * انظر ProductVariant في وثائق Salla Merchant API.
 */
function variantSkusSummary(p: Record<string, unknown>): { priceBits: string; qtySum: number | null } | null {
  const skus = p.skus;
  if (!Array.isArray(skus) || skus.length === 0) return null;
  const bits: string[] = [];
  let qtySum = 0;
  let anyQty = false;
  for (const raw of skus.slice(0, 16)) {
    if (!raw || typeof raw !== "object") continue;
    const sv = raw as Record<string, unknown>;
    let line =
      fromPriceObject(sv.taxed_price ?? sv.taxedPrice) ||
      fromPriceObject(sv.price) ||
      (typeof sv.price === "number" ? `${sv.price} ${str(sv.currency) || "SAR"}` : null) ||
      scalarOrScopedPrice(sv) ||
      fromPriceObject(sv.sale_price ?? sv.salePrice) ||
      fromPriceObject(sv.regular_price ?? sv.regularPrice);
    const label = str(sv.sku) || str(sv.id) || "متغير";
    const st = sv.stock_quantity ?? sv.stockQuantity ?? sv.quantity;
    if (typeof st === "number") {
      qtySum += st;
      anyQty = true;
    }
    if (line) bits.push(`${label}: ${line}${typeof st === "number" ? ` (مخزون ${st})` : ""}`);
  }
  if (!bits.length) return anyQty ? { priceBits: "", qtySum } : null;
  return { priceBits: bits.join(" | "), qtySum: anyQty ? qtySum : null };
}

/** سلة: السعر على المنتج أو داخل skus للمتغيرات */
function priceLine(p: Record<string, unknown>): string {
  const root = rootProductPrice(p);
  if (root) return root;
  const vs = variantSkusSummary(p);
  if (vs?.priceBits) return vs.priceBits;
  return "—";
}

function categoryNames(p: Record<string, unknown>): string {
  const raw = p.categories;
  if (Array.isArray(raw) && raw.length) {
    const names = raw
      .map((c) => {
        if (!c || typeof c !== "object") return "";
        const o = c as { name?: string };
        return o.name || "";
      })
      .filter(Boolean);
    if (names.length) return names.join("، ");
  }
  const cat = p.category;
  if (cat && typeof cat === "object" && "name" in cat) {
    const n = str((cat as { name?: string }).name);
    if (n) return n;
  }
  return "—";
}

/** خيارات / متغيرات منتج — نص مختصر */
function optionsSummary(p: Record<string, unknown>): string {
  const opts = p.options ?? p.variables;
  if (!Array.isArray(opts) || opts.length === 0) return "";
  const parts: string[] = [];
  for (const o of opts.slice(0, 12)) {
    if (!o || typeof o !== "object") continue;
    const ob = o as { name?: string; values?: unknown[]; display_type?: string };
    const nm = ob.name || "خيار";
    if (Array.isArray(ob.values) && ob.values.length) {
      const vals = ob.values
        .slice(0, 8)
        .map((v) => {
          if (v && typeof v === "object" && "name" in v) return str((v as { name?: string }).name);
          return str(v);
        })
        .filter(Boolean);
      if (vals.length) parts.push(`${nm}: ${vals.join(" / ")}`);
    } else {
      parts.push(nm);
    }
  }
  return parts.length ? parts.join(" | ") : "";
}

function quantityLine(p: Record<string, unknown>): string {
  if (p.unlimited_quantity === true || p.unlimitedQuantity === true) return "غير محدود";
  const q = str(p.quantity ?? p.stock_quantity ?? p.stockQuantity ?? p.qty);
  if (q) return q;
  const vs = variantSkusSummary(p);
  if (vs?.qtySum != null && vs.qtySum > 0) return String(vs.qtySum);
  return "—";
}

function shortDescription(p: Record<string, unknown>): string {
  const d = str(p.description) || str(p.short_description);
  if (!d) return "";
  const plain = d.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return plain.length > 500 ? `${plain.slice(0, 497)}…` : plain;
}

function rootOrVariantSku(p: Record<string, unknown>): string {
  const root = str(p.sku);
  if (root) return root;
  const skus = p.skus;
  if (!Array.isArray(skus) || !skus.length) return "—";
  const labels = skus
    .slice(0, 6)
    .map((s) => (s && typeof s === "object" ? str((s as { sku?: string }).sku) : ""))
    .filter(Boolean);
  return labels.length ? labels.join("، ") : "—";
}

function productLine(p: Record<string, unknown>): string {
  const name = str(p.name) || `#${p.id ?? "?"}`;
  const sku = rootOrVariantSku(p);
  const qty = quantityLine(p);
  let status = "—";
  if (p.status && typeof p.status === "object" && "name" in (p.status as object)) {
    status = str((p.status as { name?: string }).name);
  } else if (p.status !== undefined) {
    status = str(p.status);
  }
  const meta = p.metadata && typeof p.metadata === "object" ? (p.metadata as { url?: string }) : null;
  const url =
    str(p.url) ||
    str((p.urls as { customer?: string } | undefined)?.customer) ||
    str(meta?.url) ||
    str(p.permalink) ||
    "—";
  const imgs = p.images;
  const firstImg =
    Array.isArray(imgs) && imgs[0] && typeof imgs[0] === "object"
      ? str((imgs[0] as { url?: string }).url)
      : "";
  const img =
    str((p.image as { url?: string } | undefined)?.url) ||
    str(p.thumbnail) ||
    str(p.main_image ?? p.mainImage) ||
    firstImg ||
    str((p.images as { url?: string }[] | undefined)?.[0]?.url) ||
    "—";
  const cats = categoryNames(p);
  const opt = optionsSummary(p);
  const desc = shortDescription(p);
  const lines = [
    `### ${name}`,
    `- **SKU:** ${sku} | **المخزون (الكمية):** ${qty} | **الحالة:** ${status} | **السعر:** ${priceLine(p)}`,
    `- **التصنيفات:** ${cats}`,
    `- **رابط المنتج في المتجر:** ${url}`,
    `- **صورة (رابط):** ${img}`,
  ];
  if (desc) lines.push(`- **وصف (من لوحة سلة):** ${desc}`);
  if (opt) lines.push(`- **المتغيرات / الخيارات:** ${opt}`);
  return lines.join("\n");
}

const MAX_ENRICH_IDS = 15;

/** تفاصيل منتج كاملة من API — أغنى من format=light لعرض السعر/الرابط/الوصف */
async function fetchProductFull(
  companyId: number,
  productId: string,
): Promise<Record<string, unknown> | null> {
  const r = await sallaAdminGet(companyId, `/products/${encodeURIComponent(productId)}`, {});
  if (!r.ok) return null;
  const d = r.json.data;
  if (d && typeof d === "object" && !Array.isArray(d)) return d as Record<string, unknown>;
  return null;
}

async function enrichProductsForContext(
  companyId: number,
  rows: Record<string, unknown>[],
): Promise<Record<string, unknown>[]> {
  const out: Record<string, unknown>[] = [];
  let n = 0;
  for (const h of rows) {
    const id = String(h.id ?? "");
    if (!id || n >= MAX_ENRICH_IDS) {
      out.push(h);
      continue;
    }
    n++;
    const full = await fetchProductFull(companyId, id);
    out.push(full ?? h);
  }
  return out;
}

function formatCategoriesList(rows: unknown[]): string {
  if (!rows.length) return "_لا توجد تصنيفات أو لم تُجلب._";
  const lines: string[] = [];
  for (const c of rows.slice(0, 80)) {
    if (!c || typeof c !== "object") continue;
    const o = c as {
      id?: unknown;
      name?: string;
      url?: string;
      status?: unknown;
      items_count?: number;
      parent_id?: unknown;
    };
    const st =
      o.status && typeof o.status === "object" && "name" in (o.status as object)
        ? str((o.status as { name?: string }).name)
        : str(o.status);
    lines.push(
      `- **${o.name ?? o.id}** (id: ${o.id}) — الحالة: ${st || "—"} — العناصر: ${o.items_count ?? "—"} — رابط: ${o.url ?? "—"}`,
    );
  }
  return lines.join("\n");
}

/**
 * عدة استعلامات keyword لـ Salla — الجمل الطويلة بالعربية غالباً لا تُطابق كبحث واحد؛
 * نضيف ذيل الماركة بعد «من» وآخر كلمات العنوان.
 */
function collectSearchKeywords(msg: string | undefined): string[] {
  if (!msg) return [];
  const t = msg.replace(/\s+/g, " ").trim();
  if (t.length < 3) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (raw: string) => {
    let s = raw.replace(/\s+/g, " ").trim();
    if (s.length > 160) s = s.slice(0, 160);
    if (s.length < 3) return;
    if (seen.has(s)) return;
    seen.add(s);
    out.push(s);
  };

  push(t.length > 160 ? t.slice(0, 160) : t);

  const words = t.split(/\s+/).filter(Boolean);
  const fromTail = t.match(/من\s+(.+)$/);
  if (fromTail?.[1]) push(fromTail[1].trim());

  if (words.length >= 6) {
    push(words.slice(-5).join(" "));
    push(words.slice(-4).join(" "));
  }
  if (words.length >= 3) push(words.slice(-3).join(" "));
  if (words.length >= 2) {
    const last = words[words.length - 1];
    if (last.length >= 4) push(last);
  }

  return out.slice(0, 8);
}

/**
 * كتلة نصية لحقنها في برومبت سند — تصنيفات + منتجات (مخزون، روابط، صور، متغيرات).
 * `userMessage`: يُستخدم لطلب `/products?keyword=...` من سلة لزيادة احتمال ظهور المنتج المطلوب.
 */
export async function buildCopilotSallaCatalogBlock(
  companyId: number,
  opts?: { userMessage?: string },
): Promise<string> {
  const intro = `

---

## متجر سلة (Salla) — بيانات للإجابة كموظف خدمة عملاء

هذا القسم **مصدر معتمد** من API متجر سلة المربوط بميلن (رمز التطبيق). **يجب** استخدامه للإجابة عن المنتجات والمخزون والروابط والأسعار والتصنيفات عندما تظهر البيانات هنا — ولا تنكر أن لديك كتالوجاً إذا وُجدت منتجات أدناه.
**لا تسمّ** هذا الجدول «قاعدة المعرفة»؛ المصدر هو **سلة**. للمنتجات ذات خيارات (مقاس، لون، …) يظهر السعر والمخزون أحياناً في **متغيرات SKU** في السطر نفسه — إن وُجدت فهي البيانات الفعلية وليست «ناقصة».
إذا وُجدت **نتائج بحث سلة** لسؤال الموظف: أجب **منها** بالسعر والكمية والتصنيف والرابط وSKU — وأنت في هذه الشاشة **مساعد يقرأ بيانات المتجر المحقونة** ولست «غير خبير بالمنتجات»؛ **ممنوع** عبارات مثل «لا أملك معلومات عن المنتجات» أو «لست خبير منتجات» طالما ظهر صف منتج أدناه أو أسعار في المتغيرات.
استخدم الأقسام: **نتائج بحث** (إن وُجدت)، **التصنيفات**، **المنتجات**.
لا تخترع أرقاماً؛ إذا لم يظهر المنتج بعد، اطلب من الموظف التحقق من لوحة سلة أو تقليل/تغيير كلمات البحث.
**للمساعد:** الجدول أدناه للمرجع؛ في ردك للموظف **لخّص بلغة زميل مبيعات** ولا تنسخ الجدول حرفياً.

`;

  const searchKeywords = collectSearchKeywords(opts?.userMessage);

  const catRes = await sallaAdminGet(companyId, "/categories", {
    page: 1,
    per_page: DEFAULT_PER_PAGE,
    status: "active",
  });
  const prodRes = await sallaAdminGet(companyId, "/products", {
    page: 1,
    per_page: DEFAULT_PER_PAGE,
    format: "light",
  });

  if (!catRes.ok && catRes.status === 400 && !prodRes.ok && prodRes.status === 400) {
    return "";
  }

  const catData = catRes.ok ? ((catRes.json.data as unknown[]) ?? []) : [];
  const prodData = prodRes.ok ? ((prodRes.json.data as unknown[]) ?? []) : [];

  const warn: string[] = [];
  if (!catRes.ok && catRes.status !== 400) warn.push(`التصنيفات: ${catRes.detail}`);
  if (!prodRes.ok && prodRes.status !== 400) warn.push(`المنتجات: ${prodRes.detail}`);

  /** صفحة ثانية من المنتجات إن كانت الأولى صغيرة */
  let extraProducts: unknown[] = [];
  if (prodRes.ok && prodData.length >= DEFAULT_PER_PAGE - 1) {
    const p2 = await sallaAdminGet(companyId, "/products", {
      page: 2,
      per_page: DEFAULT_PER_PAGE,
      format: "light",
    });
    if (p2.ok) extraProducts = (p2.json.data as unknown[]) ?? [];
  }

  const allProducts = [...prodData, ...extraProducts].filter((x) => x && typeof x === "object") as Record<
    string,
    unknown
  >[];

  const searchIds = new Set<string>();
  let searchSection = "";
  if (searchKeywords.length) {
    const mergedById = new Map<string, Record<string, unknown>>();
    let lastSearchError = "";

    for (const kw of searchKeywords) {
      /** بدون `format=light` تُرجع سلة `ProductDetails` كاملاً (سعر، روابط، وصف، صور) — light كان يُسقط حقولاً عند بعض المنتجات */
      const sr = await sallaAdminGet(companyId, "/products", {
        page: 1,
        per_page: 35,
        keyword: kw,
      });
      if (!sr.ok) {
        if (sr.status !== 400) lastSearchError = sr.detail;
        continue;
      }
      const hits = ((sr.json.data as unknown[]) ?? []).filter((x) => x && typeof x === "object") as Record<
        string,
        unknown
      >[];
      for (const h of hits) {
        const id = String(h.id ?? "");
        if (!id) continue;
        if (!mergedById.has(id)) mergedById.set(id, h);
      }
    }

    for (const h of mergedById.values()) searchIds.add(String(h.id ?? ""));
    const mergedHits = [...mergedById.values()];
    const enrichedHits = await enrichProductsForContext(companyId, mergedHits);

    if (enrichedHits.length) {
      const label = searchKeywords.map((k) => `«${k}»`).join("، ");
      searchSection = `### نتائج بحث سلة (استعلامات: ${label})\n${enrichedHits.map(productLine).join("\n\n")}`;
    } else if (lastSearchError) {
      searchSection = `### نتائج بحث سلة\n_تعذّر الاتصال ببحث المنتجات: ${lastSearchError}_`;
    } else {
      const label = searchKeywords.map((k) => `«${k}»`).join("، ");
      searchSection = `### نتائج بحث سلة (جُرّب: ${label})\n_لم تُرجع سلة منتجات مطابقة — قد يختلف الاسم في لوحة التحكم؛ جرّب الماركة أو جزءاً أقصر من العنوان._`;
    }
  }

  const rest = allProducts.filter((p) => !searchIds.has(String(p.id ?? "")));
  const catSection = `### التصنيفات (سلة)\n${formatCategoriesList(catData)}`;
  const prodSection =
    rest.length > 0
      ? `### المنتجات (أول صفحات من الكتالوج — قد لا تشمل كل الأصناف)\n${rest.map(productLine).join("\n\n")}`
      : "### المنتجات (قائمة عامة)\n_لا توجد صفوف إضافية بعد استبعاد نتائج البحث، أو القائمة فارغة._";

  const parts = [intro.trim(), searchSection, catSection, prodSection].filter(Boolean);
  const warnLine = warn.length ? `\n\n_ملاحظة: ${warn.join(" — ")}._` : "";
  const body = [...parts, warnLine].join("\n\n");
  return truncateBlock(body);
}
