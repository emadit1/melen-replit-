# استكشاف أعطال الـ API (شاشة بيضاء / تحميل لا ينتهي / لا يظهر JSON)

## المهم أولاً

مسارات الـ API **ترجع JSON** وليست صفحة HTML.  
فتح `http://localhost:8080/api/healthz` في **متصفح عادي** قد يعرض JSON كسلسلة نصية، أو يبدو غريباً بسبب **إضافات المتصفح** (Extensions) أو معاينة داخلية.

**كلمة "print" أو مربع اختيار (checkbox)** في الصفحة **ليست من كود المشروع** — غالباً من إضافة متصفح، أو نافذة طباعة، أو معاينة مدمجة.

---

## الطريقة الصحيحة للتحقق أن الـ API شغال

### 1) من PowerShell (الأدق)

```powershell
curl.exe -s http://127.0.0.1:8080/api/healthz
```

المتوقع: سطر يشبه `{"status":"ok"}`

مع تفاصيل الاتصال:

```powershell
curl.exe -v http://127.0.0.1:8080/api/healthz
```

### 2) تأكد أن السيرفر فعلاً يعمل

في الطرفية التي تشغّل الـ API يجب أن ترى شيئاً مثل:

`Server listening on port 8080`

إذا لم يظهر ذلك:

- **يجب ضبط `DATABASE_URL`** قبل التشغيل؛ بدونها قد يفشل تحميل التطبيق عند الاستيراد (انظر رسالة الخطأ في الطرفية).
- شغّل من جذر المشروع كما في `README.md` أو `scripts/dev-api.ps1`.

### 3) هل المنفذ 8080 هو الـ API فعلاً؟

```powershell
netstat -ano | findstr :8080
```

إذا كان تطبيق آخر يستخدم 8080، قد تحصل على استجابة غير متوقعة أو اتصال يتعطل.

---

## «المسار غير موجود» عند فتح `/api/auth/login` في المتصفح

- **السبب:** رابط تسجيل الدخول يعمل بـ **POST** فقط (جسم JSON فيه `email` و `password`).  
  شريط عنوان المتصفح يطلب الصفحة بـ **GET** → لا يوجد مسار GET قديم كان يعيد 404.
- **الحل:** سجّل الدخول من **واجهة التطبيق** (`http://localhost:5173/login`)، أو استخدم **curl / Postman** مع POST.
- بعد التعديل الأخير في الـ API، فتح GET على `/api/auth/login` قد يعيد **405** مع رسالة توضح أن POST مطلوب (بدل 404).

---

## «لازم تسجيل دخول» على `/api/tickets`

طبيعي: **قائمة التذاكر محمية**. يجب أولاً تسجيل الدخول من الواجهة ليُحفظ الـ token، أو إرسال الهيدر:

`Authorization: Bearer <token>`  
(الـ token يُعاد من `POST /api/auth/login`).

---

## `healthz` ترجع `ok` فقط — «مفيش داتا»

هذا **متعمد**: فحص الصحة يعيد شيئاً بسيطاً مثل `{"status":"ok"}` للتأكد أن السيرفر يعمل.  
للبيانات الحقيقية استخدم بعد تسجيل الدخول: `/api/tickets`, `/api/dashboard/stats`, إلخ.

---

## «التحميل لا ينتهي» (Tab يدور)

| السبب المحتمل | ماذا تفعل |
|-----------------|----------|
| الـ API غير مشغّل | شغّل الـ API واقرأ الأخطاء في الطرفية |
| عنوان خاطئ / بروكسي | جرّب `127.0.0.1` بدل `localhost` |
| جدار ناري أو VPN | عطّل مؤقتاً للاختبار أو اسمح للمنفذ |
| إضافة متصفح تعترض الطلب | جرّب نافذة خاصة (Incognito) بدون إضافات |

---

## خطأ «حدث خطأ في التصنيف» على `/api/ai/classify` (أو أي endpoint للـ AI)

- التصنيف يعتمد على **Google Gemini** عبر المتغير **`AI_INTEGRATIONS_GEMINI_API_KEY`**.
- بدون مفتاح حقيقي، الطلب إلى Google يفشل ويظهر الرسالة العامة (في **التطوير** أصبح الرد يتضمن حقل **`detail`** يشرح الخطأ بعد إعادة تشغيل الـ API).
- **الحل:** أنشئ مفتاحاً من [Google AI Studio](https://aistudio.google.com/apikey) ثم قبل تشغيل الـ API:

```powershell
$env:AI_INTEGRATIONS_GEMINI_API_KEY = "مفتاحك_هنا"
```

أو أضف السطر في ملف `.env` إن كنت تستخدمه مع السيرفر. راجع أيضاً `.env.example`.

- إذا غيّرت مزود/مهمة من **إعدادات الذكاء** في التطبيق إلى Claude أو DeepSeek، لازم تكون **مفاتيح تلك المزودات** مضبوطة في الإعدادات.

---

## Postman: إعداد أولي (بدل Signup) ثم Login

في هذا المشروع **لا يوجد** endpoint عام اسمه `signup`. التسجيل الأول يكون كالتالي:

| الحالة | الـ Endpoint | الوصف |
|--------|--------------|--------|
| **قاعدة بيانات فارغة** (أول مرة، لا توجد شركة بعد) | `POST /api/auth/setup` | ينشئ **شركة + حساب مدير (admin)** — يُسمّى غالباً «إعداد الأولي» وليس تسجيل مستخدم جديد لاحقاً |
| **بعد وجود شركة** | `POST /api/auth/login` | تسجيل الدخول بالبريد وكلمة المرور |
| مستخدمين إضافيين | `POST /api/users` | يحتاج **admin** مسجّل + Bearer token |

### 1) إنشاء الحساب الأول (مرة واحدة فقط إن لم يُعدَ النظام)

- **Method:** `POST`  
- **URL:** `http://127.0.0.1:8080/api/auth/setup`  
- **Headers:** `Content-Type: application/json`  
- **Body → raw → JSON:**

```json
{
  "company_name": "Melen",
  "full_name": "Melen Admin",
  "email": "melen@melen.com",
  "password": "melen"
}
```

- إذا رجع **400** مع `"النظام مُعَد مسبقاً"` → الشركة موجودة بالفعل؛ **لا تستخدم setup**، استخدم **login** بنفس البريد إن كان هذا المستخدم هو المدير، أو سجّل دخول بحساب المدير وأنشئ مستخدماً من `/api/users`.

### 2) تسجيل الدخول (Postman)

- **Method:** `POST`  
- **URL:** `http://127.0.0.1:8080/api/auth/login`  
- **Headers:** `Content-Type: application/json`  
- **Body → raw → JSON:**

```json
{
  "email": "melen@melen.com",
  "password": "melen"
}
```

- الرد الناجح يحتوي **`token`** — استخدمه في طلبات أخرى:  
  **Headers:** `Authorization: Bearer <token>`

---

## Gemini: `API_KEY_INVALID` رغم مفتاح جديد

الخطأ يأتي من **خوادم Google** (`generativelanguage.googleapis.com`)، وليس من كود الواجهة فقط.

1. **تفعيل الـ API:** في [Google Cloud Console](https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com) للمشروع المرتبط بالمفتاح، فعّل **Generative Language API**.
2. **قيود المفتاح:** من [Credentials](https://console.cloud.google.com/apis/credentials) — إن وُضعت قيود «مواقع ويب» أو تطبيقات فقط، طلبات السيرفر الخلفي قد تُرفض. للتجربة: مفتاح بدون قيود، أو قيود API = **Generative Language API** فقط.
3. **المنطقة والفوترة:** إن ظهرت رسالة عن عدم توفر الطبقة المجانية في بلدك، فعّل **الفوترة** من Google AI Studio حسب [دليل Google](https://ai.google.dev/gemini-api/docs/troubleshooting).
4. **مفتاح مكشوف:** Google قد يعطّل مفاتيح نُشرت علناً — أنشئ مفتاحاً جديداً ولا تضعه في شات أو GitHub.

اختبار سريع من الطرفية (استبدل `YOUR_KEY`):

```powershell
curl.exe -s -H "x-goog-api-key: YOUR_KEY" -H "Content-Type: application/json" -d "{\"contents\":[{\"parts\":[{\"text\":\"Hi\"}]}]}" "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
```

---

## ملخص

- **اختبر الـ API بـ `curl` أو Postman** وليس بالاعتماد على شكل الصفحة في المتصفح فقط.
- **الشاشة البيضاء + عناصر غريبة (print/checkbox)** غالباً **ليست من الـ backend** — جرّب نافذة خاصة أو تعطيل الإضافات.
