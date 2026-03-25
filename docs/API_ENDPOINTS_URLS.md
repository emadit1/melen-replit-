# كل مسارات الـ API — عناوين جاهزة للـ Postman

**القاعدة:** `http://127.0.0.1:8080/api` + المسار من الجدول.

**مع التوكن:** في Postman → Authorization → Type **Bearer Token** → الصق التوكن.  
أو Header: `Authorization: Bearer <TOKEN>`

**استبدل:** `:id`، `:ticketId`، `:phone`، `:slug`، `:provider`، `:taskType` بقيم حقيقية من ردود الـ API.

---

## بدون توكن (عام / إعداد)

| Method | المسار الكامل |
|--------|----------------|
| GET | http://127.0.0.1:8080/api/healthz |
| GET | http://127.0.0.1:8080/api/auth/login |
| POST | http://127.0.0.1:8080/api/auth/login |
| POST | http://127.0.0.1:8080/api/auth/google |
| GET | http://127.0.0.1:8080/api/auth/setup |
| POST | http://127.0.0.1:8080/api/auth/setup |
| GET | http://127.0.0.1:8080/api/wa/webhook |
| POST | http://127.0.0.1:8080/api/wa/webhook |
| POST | http://127.0.0.1:8080/api/portal/lookup |
| POST | http://127.0.0.1:8080/api/portal/reply |
| GET | http://127.0.0.1:8080/api/portal/branding/:slug |
| POST | http://127.0.0.1:8080/api/portal/upload |
| POST | http://127.0.0.1:8080/api/widget/init |
| POST | http://127.0.0.1:8080/api/widget/message |
| GET | http://127.0.0.1:8080/api/widget/messages/:ticketId |
| GET | http://127.0.0.1:8080/api/widget/config/:slug |
| GET | http://127.0.0.1:8080/api/widget/embed.js |

---

## يحتاج توكن (Bearer)

### مصادقة

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/auth/me |
| POST | http://127.0.0.1:8080/api/auth/logout |

### مستخدمون وأقسام

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/users |
| POST | http://127.0.0.1:8080/api/users |
| GET | http://127.0.0.1:8080/api/users/:id |
| PATCH | http://127.0.0.1:8080/api/users/:id |
| DELETE | http://127.0.0.1:8080/api/users/:id |
| GET | http://127.0.0.1:8080/api/departments |
| POST | http://127.0.0.1:8080/api/departments |
| PATCH | http://127.0.0.1:8080/api/departments/:id |
| DELETE | http://127.0.0.1:8080/api/departments/:id |

### تذاكر وملاحظات ومرفقات

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/tickets |
| POST | http://127.0.0.1:8080/api/tickets |
| GET | http://127.0.0.1:8080/api/tickets/:id |
| PATCH | http://127.0.0.1:8080/api/tickets/:id |
| DELETE | http://127.0.0.1:8080/api/tickets/:id |
| PATCH | http://127.0.0.1:8080/api/tickets/:id/status |
| PATCH | http://127.0.0.1:8080/api/tickets/:id/assign |
| GET | http://127.0.0.1:8080/api/tickets/:ticketId/notes |
| POST | http://127.0.0.1:8080/api/tickets/:ticketId/notes |
| GET | http://127.0.0.1:8080/api/tickets/:ticketId/attachments |
| POST | http://127.0.0.1:8080/api/tickets/:ticketId/attachments |

### إعدادات وإشعارات

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/settings |
| PATCH | http://127.0.0.1:8080/api/settings |
| GET | http://127.0.0.1:8080/api/notifications |
| PATCH | http://127.0.0.1:8080/api/notifications/:id/read |
| POST | http://127.0.0.1:8080/api/notifications/read-all |

### لوحة وتقارير

| Method | URL |
|--------|-----| 
| GET | http://127.0.0.1:8080/api/dashboard/stats |
| GET | http://127.0.0.1:8080/api/reports/overview |
| GET | http://127.0.0.1:8080/api/reports/heatmap |
| GET | http://127.0.0.1:8080/api/reports/trends |
| GET | http://127.0.0.1:8080/api/reports/comparison |
| GET | http://127.0.0.1:8080/api/reports/agents |
| GET | http://127.0.0.1:8080/api/reports/departments |
| GET | http://127.0.0.1:8080/api/reports/ticket-reasons |
| GET | http://127.0.0.1:8080/api/reports/sla |
| GET | http://127.0.0.1:8080/api/reports/backlog |
| GET | http://127.0.0.1:8080/api/reports/forecast |
| GET | http://127.0.0.1:8080/api/reports/spike-check |
| GET | http://127.0.0.1:8080/api/reports/export |
| GET | http://127.0.0.1:8080/api/reports/scheduled |
| POST | http://127.0.0.1:8080/api/reports/scheduled |
| PATCH | http://127.0.0.1:8080/api/reports/scheduled/:id |
| DELETE | http://127.0.0.1:8080/api/reports/scheduled/:id |
| POST | http://127.0.0.1:8080/api/reports/rate-ticket |
| GET | http://127.0.0.1:8080/api/dashboard/config |
| PUT | http://127.0.0.1:8080/api/dashboard/config |

### ذكاء اصطناعي (إجراءات)

| Method | URL |
|--------|-----|
| POST | http://127.0.0.1:8080/api/ai/classify |
| POST | http://127.0.0.1:8080/api/ai/suggest-reply |
| POST | http://127.0.0.1:8080/api/ai/summarize |
| POST | http://127.0.0.1:8080/api/ai/sentiment |
| POST | http://127.0.0.1:8080/api/ai/improve-text |
| POST | http://127.0.0.1:8080/api/ai/translate |
| POST | http://127.0.0.1:8080/api/ai/detect-escalation |

### إعدادات AI ولوحة AI

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/ai/settings/providers |
| PATCH | http://127.0.0.1:8080/api/ai/settings/providers/:provider |
| POST | http://127.0.0.1:8080/api/ai/settings/providers/:provider/tasks
| GET | http://127.0.0.1:8080/api/ai/settings/tasks |
| PATCH | http://127.0.0.1:8080/api/ai/settings/tasks/:taskType |
| GET | http://127.0.0.1:8080/api/ai/settings/models |
| GET | http://127.0.0.1:8080/api/ai/dashboard/stats |

### Copilot

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/copilot/conversations |
| POST | http://127.0.0.1:8080/api/copilot/conversations |
| GET | http://127.0.0.1:8080/api/copilot/conversations/:id/messages |
| DELETE | http://127.0.0.1:8080/api/copilot/conversations/:id |
| PATCH | http://127.0.0.1:8080/api/copilot/conversations/:id/pin |
| POST | http://127.0.0.1:8080/api/copilot/conversations/:id/messages |

### قاعدة معرفة وردود جاهزة

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/knowledge-base/articles |
| POST | http://127.0.0.1:8080/api/knowledge-base/articles |
| PATCH | http://127.0.0.1:8080/api/knowledge-base/articles/:id |
| DELETE | http://127.0.0.1:8080/api/knowledge-base/articles/:id |
| GET | http://127.0.0.1:8080/api/knowledge-base/files |
| GET | http://127.0.0.1:8080/api/canned-responses |
| POST | http://127.0.0.1:8080/api/canned-responses |
| PATCH | http://127.0.0.1:8080/api/canned-responses/:id |
| DELETE | http://127.0.0.1:8080/api/canned-responses/:id |

### أتمتة

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/automation/rules |
| POST | http://127.0.0.1:8080/api/automation/rules |
| PATCH | http://127.0.0.1:8080/api/automation/rules/:id |
| DELETE | http://127.0.0.1:8080/api/automation/rules/:id |
| GET | http://127.0.0.1:8080/api/automation/templates |
| POST | http://127.0.0.1:8080/api/automation/run |

### واتساب (JWT)

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/wa/messages |
| GET | http://127.0.0.1:8080/api/wa/messages/:phone |
| POST | http://127.0.0.1:8080/api/wa/send |
| PATCH | http://127.0.0.1:8080/api/wa/conversations/:phone/status |
| PATCH | http://127.0.0.1:8080/api/wa/conversations/:phone/assign |
| POST | http://127.0.0.1:8080/api/wa/send-test |

### بريد، سلة، تقييمات، تدقيق، ويبهوك، مفاتيح

| Method | URL |
|--------|-----|
| GET | http://127.0.0.1:8080/api/email/settings |
| PATCH | http://127.0.0.1:8080/api/email/settings |
| POST | http://127.0.0.1:8080/api/email/test |
| POST | http://127.0.0.1:8080/api/email/send |
| GET | http://127.0.0.1:8080/api/salla/order/:orderNumber |
| GET | http://127.0.0.1:8080/api/salla/customer/:phone |
| GET | http://127.0.0.1:8080/api/salla/orders |
| GET | http://127.0.0.1:8080/api/google-reviews |
| PATCH | http://127.0.0.1:8080/api/google-reviews/settings |
| GET | http://127.0.0.1:8080/api/audit-logs |
| GET | http://127.0.0.1:8080/api/webhooks |
| POST | http://127.0.0.1:8080/api/webhooks |
| PATCH | http://127.0.0.1:8080/api/webhooks/:id |
| DELETE | http://127.0.0.1:8080/api/webhooks/:id |
| GET | http://127.0.0.1:8080/api/api-keys |
| POST | http://127.0.0.1:8080/api/api-keys |
| DELETE | http://127.0.0.1:8080/api/api-keys/:id |

---

## Postman — سريع

1. أنشئ Environment variable اسمه مثلاً `base` = `http://127.0.0.1:8080/api`
2. Variable `token` = التوكن من login
3. للطلبات المحمية: Authorization → Bearer → `{{token}}`

أو URL كامل: انسخ أي سطر من الجداول أعلاه.

---

## صلاحيات إضافية

بعض المسارات تتطلب دور **admin** أو **admin أو supervisor** بالإضافة للتوكن؛ إذا رجع **403** جرّب بحساب admin.
