# توثيق ميزات الـ Backend (API) — Melen HelpDesk

## عنوان الـ Base URL (مهم — من هنا تبني أي endpoint)

| أين تختبر من؟ | الـ Base (انسخه كما هو) | مثال كامل لـ health |
|----------------|-------------------------|----------------------|
| **مباشرة على الـ API** (المنفذ 8080) | `http://127.0.0.1:8080/api` | `http://127.0.0.1:8080/api/healthz` |
| **من الواجهة Vite** (المنفذ 5173 — نفس المسارات، البروكسي يوجّه للـ API) | `http://localhost:5173/api` | `http://localhost:5173/api/healthz` |

**القاعدة:** أي مسار في الجداول أدناه يُلصق **بعد** `/api` — يعني:

```text
{الـ Base أعلاه}/{المسار من الجدول}
```

أمثلة جاهزة للنسخ:

```text
http://127.0.0.1:8080/api/healthz
http://127.0.0.1:8080/api/auth/login          ← POST فقط
http://127.0.0.1:8080/api/auth/setup          ← POST فقط
http://127.0.0.1:8080/api/tickets              ← GET يحتاج Bearer بعد تسجيل الدخول
```

**ملاحظة:** الـ **URL الكامل مش «ظاهر» في المشروع كقائمة واحدة جاهزة في الواجهة** — المسارات معرّفة في الكود (`artifacts/api-server/src/routes/`) وموثّقة هنا وفي `lib/api-spec/openapi.yaml`.

**التوثيق المرجعي الإضافي:** يوجد `lib/api-spec/openapi.yaml` (قد لا يغطي كل المسارات مثل `/auth/setup`).

---

## 1. كيفية الاختبار اليدوي

| الخطوة | الوصف |
|--------|--------|
| تشغيل API | `PORT=8080`، `DATABASE_URL`، `JWT_SECRET` (أو الافتراضي في التطوير) |
| إعداد أول مرة | `POST /api/auth/setup` (قاعدة فارغة) أو استخدام لوحة `/setup` في الواجهة |
| تسجيل الدخول | `POST /api/auth/login` بـ `{ "email", "password" }` → يعيد **token** |
| الطلبات المحمية | Header: `Authorization: Bearer <token>` |

**ملاحظة:** اختبارات آلية شاملة (Jest/Supertest) غير مضمّنة في هذا المستند؛ القائمة أدناه **قائمة تحقق يدوية** لكل ميزة.

---

## 2. الصحة والمصادقة

| الميزة | الطريقة | المسار | الصلاحية | ماذا يفعل؟ | اختبار سريع |
|--------|---------|--------|----------|------------|-------------|
| Health | GET | `/healthz` | لا | حالة الخادم | `curl http://localhost:8080/api/healthz` |
| تسجيل دخول | POST | `/auth/login` | لا | JWT + مستخدم | body: email, password |
| Google | POST | `/auth/google` | لا | دخول عبر Google | إن وُجد التكامل |
| المستخدم الحالي | GET | `/auth/me` | نعم | بيانات الجلسة | بعد login |
| خروج | POST | `/auth/logout` | نعم | إنهاء الجلسة | |
| إعداد أولي | POST | `/auth/setup` | لا (قاعدة فارغة) | شركة + مدير | مرة واحدة |

---

## 3. المستخدمون والأقسام

| الميزة | الطريقة | المسار | الصلاحية | اختبار |
|--------|---------|--------|----------|--------|
| قائمة مستخدمين | GET | `/users` | مسجل | query: role, department_id |
| إنشاء مستخدم | POST | `/users` | admin | |
| جلب مستخدم | GET | `/users/:id` | مسجل | |
| تعديل | PATCH | `/users/:id` | admin | |
| حذف | DELETE | `/users/:id` | admin | |
| أقسام | GET/POST | `/departments` | مسجل / admin+supervisor لإنشاء | |
| تعديل/حذف قسم | PATCH/DELETE | `/departments/:id` | admin أو supervisor / admin | |

---

## 4. التذاكر والملاحظات والمرفقات

| الميزة | الطريقة | المسار | الصلاحية | ملاحظات |
|--------|---------|--------|----------|---------|
| قائمة تذاكر | GET | `/tickets` | JWT أو API key **tickets:read** | |
| إنشاء تذكرة | POST | `/tickets` | JWT أو **tickets:write** | |
| تفاصيل | GET | `/tickets/:id` | نفس المذكور | |
| تحديث | PATCH | `/tickets/:id` | نفس المذكور | |
| حذف | DELETE | `/tickets/:id` | JWT فقط | |
| حالة | PATCH | `/tickets/:id/status` | JWT | |
| إسناد | PATCH | `/tickets/:id/assign` | JWT | |
| ملاحظات | GET/POST | `/tickets/:ticketId/notes` | JWT أو **notes:read/write** | |
| مرفقات | GET/POST | `/tickets/:ticketId/attachments` | JWT | |

---

## 5. الإعدادات العامة والإشعارات

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| إعدادات النظام | GET/PATCH | `/settings` | مسجل / **admin** للتعديل |
| إشعارات | GET | `/notifications` | مسجل |
| تعليم كمقروء | PATCH | `/notifications/:id/read` | مسجل |
| تعليم الكل | POST | `/notifications/read-all` | مسجل |

---

## 6. لوحة التحكم والتقارير

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| إحصائيات لوحة | GET | `/dashboard/stats` | مسجل |
| نظرة عامة تقارير | GET | `/reports/overview` | مسجل |
| خريطة حرارية | GET | `/reports/heatmap` | مسجل |
| اتجاهات | GET | `/reports/trends` | مسجل |
| مقارنة | GET | `/reports/comparison` | مسجل |
| وكلاء | GET | `/reports/agents` | مسجل |
| أقسام | GET | `/reports/departments` | admin أو supervisor |
| أسباب التذاكر | GET | `/reports/ticket-reasons` | مسجل |
| SLA | GET | `/reports/sla` | مسجل |
| تراكم | GET | `/reports/backlog` | مسجل |
| توقعات | GET | `/reports/forecast` | مسجل |
| فحص ذروة | GET | `/reports/spike-check` | مسجل |
| تصدير | GET | `/reports/export` | admin أو supervisor |
| تقارير مجدولة | GET/POST/PUT/PATCH/DELETE | `/reports/scheduled` ومسارات فرعية | admin أو supervisor |
| تقييم تذكرة | POST | `/reports/rate-ticket` | مسجل |
| إعداد لوحة (تقارير) | GET | `/dashboard/config` | مسجل |
| حفظ إعداد لوحة | PUT | `/dashboard/config` | مسجل |

---

## 7. الذكاء الاصطناعي (إجراءات + إعدادات + لوحة + مساعد)

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| تصنيف | POST | `/ai/classify` | مسجل |
| اقتراح رد | POST | `/ai/suggest-reply` | مسجل |
| تلخيص | POST | `/ai/summarize` | مسجل |
| مشاعر | POST | `/ai/sentiment` | مسجل |
| تحسين نص | POST | `/ai/improve-text` | مسجل |
| ترجمة | POST | `/ai/translate` | مسجل |
| تصعيد | POST | `/ai/detect-escalation` | مسجل |
| مزودو AI | GET/PATCH | `/ai/settings/providers` و `.../:provider` | admin أو supervisor / admin للتعديل |
| اختبار مزود | POST | `/ai/settings/providers/:provider/test` | admin |
| مهام AI | GET/PATCH | `/ai/settings/tasks` و `.../:taskType` | admin أو supervisor / admin |
| نماذج | GET | `/ai/settings/models` | مسجل |
| إحصائيات AI dashboard | GET | `/ai/dashboard/stats` | admin أو supervisor |
| محادثات Copilot | GET/POST | `/copilot/conversations` | مسجل |
| رسائل محادثة | GET/POST | `/copilot/conversations/:id/messages` | مسجل |
| حذف/تثبيت محادثة | DELETE/PATCH | `/copilot/conversations/:id` و .../pin | مسجل |

---

## 8. قاعدة المعرفة والردود الجاهزة

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| مقالات | GET/POST/PATCH/DELETE | `/knowledge-base/articles` | مسجل / admin+supervisor للكتابة |
| ملفات KB | GET | `/knowledge-base/files` | مسجل |
| ردود جاهزة | CRUD | `/canned-responses` | مسجل |

---

## 9. الأتمتة

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| قواعد | GET/POST/PATCH/DELETE | `/automation/rules` | admin+supervisor للقراءة / admin للكتابة |
| قوالب | GET | `/automation/templates` | admin أو supervisor |
| تشغيل يدوي | POST | `/automation/run` | admin |

---

## 10. واتساب

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| رسائل | GET | `/wa/messages` | مسجل |
| حسب الهاتف | GET | `/wa/messages/:phone` | مسجل |
| إرسال | POST | `/wa/send` | مسجل |
| حالة محادثة | PATCH | `/wa/conversations/:phone/status` | مسجل |
| إسناد | PATCH | `/wa/conversations/:phone/assign` | مسجل |
| اختبار إرسال | POST | `/wa/send-test` | admin |
| Webhook | GET/POST | `/wa/webhook` | عام (للمنصة) |

---

## 11. البريد، سلة، تقييمات Google، التدقيق

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| إعدادات بريد | GET/PATCH | `/email/settings` | admin |
| اختبار بريد | POST | `/email/test` | admin |
| إرسال | POST | `/email/send` | مسجل |
| طلب سلة | GET | `/salla/order/:orderNumber` | مسجل |
| عميل سلة | GET | `/salla/customer/:phone` | مسجل |
| طلبات | GET | `/salla/orders` | مسجل |
| تقييمات Google | GET | `/google-reviews` | مسجل |
| إعدادات تقييمات | PATCH | `/google-reviews/settings` | admin |
| سجل تدقيق | GET | `/audit-logs` | admin أو supervisor |

---

## 12. البوابة، الويدجت، الويبهوك، المفاتيح

| الميزة | الطريقة | المسار | الصلاحية |
|--------|---------|--------|----------|
| بحث بوابة | POST | `/portal/lookup` | عام + rate limit |
| رد بوابة | POST | `/portal/reply` | عام + rate limit |
| براندينغ | GET | `/portal/branding/:slug` | عام |
| رفع بوابة | POST | `/portal/upload` | عام + rate limit |
| تهيئة ويدجت | POST | `/widget/init` | عام + limit |
| رسالة ويدجت | POST | `/widget/message` | عام + limit |
| رسائل التذكرة | GET | `/widget/messages/:ticketId` | عام |
| إعداد ويدجت | GET | `/widget/config/:slug` | عام |
| سكربت embed | GET | `/widget/embed.js` | عام |
| Webhooks | CRUD | `/webhooks` | admin |
| API keys | GET/POST/DELETE | `/api-keys` و `/api-keys/:id` | admin |

---

## 13. حالة الاختبار (يدوي)

| المنطقة | الحالة المقترحة |
|---------|-----------------|
| Health + Auth | يجب اختبارها أولاً (setup → login → me) |
| Users / Departments | يعتمد على أدوار المستخدم الاختباري |
| Tickets / Notes / Attachments | يعتمد على بيانات تجريبية |
| AI | يعتمد على مفاتيح المزودين في البيئة |
| WA / Email / Salla / Google | يعتمد على تكاملات خارجية |
| Portal / Widget | اختبار بدون JWT حسب الحدود |

**لا يوجد في هذا المستند تقرير «جميع الاختبارات نجحت»** لأن ذلك يتطلب تشغيل بيئة + بيانات + مفاتيح؛ استخدم الجدول أعلاه كـ **خطة اختبار**.

---

## 14. مرجع سريع للأدوار

- **`requireRole("admin")`**: مسارات إدارية صارمة.
- **`requireRole("admin", "supervisor")`**: قراءة/تقارير إضافية.
- **`authOrApiKey`**: تذاكر/ملاحظات عبر API key مع صلاحيات محددة.

---

*آخر تحديث للمسارات من الكود: `artifacts/api-server/src/routes/*.ts`.*
