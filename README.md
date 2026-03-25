# Melen HelpDesk

## المتطلبات

- Node.js 20+
- pnpm (`corepack enable` ثم يتوفّر `pnpm`)
- PostgreSQL محلي أو Docker

## إعداد قاعدة البيانات (مرة واحدة — **ضروري** قبل الإعداد/الدخول)

1. أنشئ قاعدة باسم `helpdesk` في PostgreSQL (أو أي اسم وتعدّل الرابط).
2. من جذر المشروع، **بنفس `DATABASE_URL` الذي يستخدمه الـ API**:

```powershell
$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/helpdesk"
corepack pnpm --filter @workspace/db push
```

أو:

```powershell
$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/helpdesk"
.\scripts\db-push.ps1
```

بدون هذه الخطوة يظهر خطأ مثل: `Failed query: select ... from "companies"`.

## تشغيل المشروع محلياً (Windows PowerShell)

**نافذة 1 — الـ API:**

```powershell
Set-Location "E:\Project Melen\HelpDeskReplit"

$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/helpdesk"
$env:JWT_SECRET   = "your-secret-at-least-16-chars-long"
$env:PORT         = "8080"
$env:NODE_ENV     = "development"

corepack pnpm --filter ./artifacts/api-server exec tsx ./src/index.ts
```

أو من السكربت (يضبط `JWT_SECRET` افتراضياً للتطوير إن لم تضبطه):

```powershell
$env:DATABASE_URL = "postgresql://postgres:YOUR_PASSWORD@localhost:5432/helpdesk"
.\scripts\dev-api.ps1
```

**نافذة 2 — الواجهة (Vite):**

```powershell
Set-Location "E:\Project Melen\HelpDeskReplit"

$env:PORT = "5173"
corepack pnpm --filter ./artifacts/helpdesk dev
```

أو:

```powershell
.\scripts\dev-helpdesk.ps1
```

- افتح المتصفح: **http://localhost:5173/**
- أول مرة مع قاعدة فارغة: **http://localhost:5173/setup** لإنشاء الشركة وحساب المدير، ثم سجّل الدخول.

## ملاحظات

- إذا ظهرت أخطاء عن جداول مفقودة، تأكد من تنفيذ `pnpm --filter @workspace/db push`.
- `JWT_SECRET` مطلوب في الإنتاج؛ في التطوير يُستخدم افتراضي غير آمن مع تحذير في الـ console إن لم تضبطه.

## توثيق إضافي

- **الواجهة بدون أنماط (Tailwind لا يظهر) محلياً:** [docs/FRONTEND_STYLING_TROUBLESHOOTING.md](docs/FRONTEND_STYLING_TROUBLESHOOTING.md)
- **ميزات الـ Backend ومسارات الـ API وقائمة اختبار يدوية:** [docs/BACKEND_API_FEATURES.md](docs/BACKEND_API_FEATURES.md)
- **شاشة بيضاء / تحميل لا ينتهي عند فتح `/api/...` في المتصفح:** [docs/API_TROUBLESHOOTING.md](docs/API_TROUBLESHOOTING.md)
- **قائمة كل عناوين الـ API جاهزة لـ Postman (مع التوكن):** [docs/API_ENDPOINTS_URLS.md](docs/API_ENDPOINTS_URLS.md)
