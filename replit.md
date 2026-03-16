# Melen HelpDesk

## Overview

Arabic-first customer support SaaS system. pnpm workspace monorepo using TypeScript. Multi-tenant with company_id on every table. JWT auth with bcrypt passwords. AI copilot "سند" (Sanad) with multi-model routing (Gemini/Claude/DeepSeek).

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Frontend**: React + Vite + Tailwind CSS v4 + Framer Motion
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **AI**: Google Gemini (via Replit AI Integrations), Claude, DeepSeek (via API keys)

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server (port 8080)
│   └── helpdesk/           # React+Vite frontend (port via $PORT, preview at /)
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks + custom-fetch with auto auth
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   ├── db/                 # Drizzle ORM schema + DB connection
│   └── integrations-gemini-ai/ # Gemini AI integration via Replit proxy
├── scripts/                # Utility scripts
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Key Credentials

- Admin login: admin@melen.sa / admin123
- 3 seeded users: مدير النظام (admin), أحمد المشرف (supervisor), محمد الوكيل (agent), سارة الوكيل (agent)
- 3 departments: الدعم الفني, المبيعات, الشحن والتوصيل
- 8 seeded tickets with subjects

## Database Tables

1. companies - Multi-tenant companies
2. users - With roles (admin/supervisor/agent), bcrypt passwords
3. departments - Support departments per company
4. tickets - With subject, customer info, status, priority, SLA, channel
5. notes - Ticket replies/internal notes
6. notifications - User notifications
7. wa_messages - WhatsApp message log
8. settings - Company settings (brand, hours, WhatsApp, email IMAP/SMTP, sla_business_hours_only, google_place_id, salla_token)
9. attachments - File attachments
10. audit_logs - Activity audit trail
11. canned_responses - Preset reply templates
12. ai_provider_configs - AI provider settings (Gemini/Claude/DeepSeek) per company
13. ai_task_configs - AI task-to-model mapping per company
14. ai_usage_logs - AI token usage tracking
15. knowledge_base_articles - Knowledge base articles for AI context
16. knowledge_base_files - Uploaded files for knowledge base
17. copilot_conversations - Copilot chat sessions
18. copilot_messages - Copilot chat messages
19. dashboard_configs - Per-user dashboard widget preferences (visibility + order)
20. scheduled_reports - Scheduled report delivery configs (schedule, recipients, format)
21. ticket_ratings - Customer satisfaction ratings per ticket (1-5 scale)
22. automation_rules - Automation rules (trigger_type, conditions, actions, enabled, priority)
23. webhook_configs - Webhook endpoints (url, secret, events, enabled, failure_count)
24. api_keys - API keys for external access (key_hash, key_prefix, permissions)

## API Routes

All under `/api` prefix:
- Auth: POST /auth/login, POST /auth/setup, GET /auth/me, POST /auth/logout
- Tickets: CRUD /tickets, PATCH /tickets/:id/status, PATCH /tickets/:id/assign
- Notes: GET/POST /tickets/:id/notes
- Departments: CRUD /departments
- Users: CRUD /users
- Dashboard: GET /dashboard/stats, GET /dashboard/config, PUT /dashboard/config
- Reports: GET /reports/overview, /reports/heatmap, /reports/trends, /reports/comparison, /reports/agents, /reports/departments, /reports/ticket-reasons, /reports/sla, /reports/backlog, /reports/forecast, /reports/spike-check, /reports/export (CSV/XLSX/PDF)
- Scheduled Reports: GET/POST/PATCH/DELETE /reports/scheduled
- Ticket Ratings: POST /reports/rate-ticket
- Notifications: GET/PATCH /notifications
- WhatsApp: POST /wa/send, POST /wa/send-test (admin only), POST /wa/webhook
- Settings: GET/PATCH /settings
- Attachments: POST /attachments
- Audit Logs: GET /audit-logs
- Canned Responses: CRUD /canned-responses
- Salla: GET /salla/order/:orderNumber, GET /salla/customer/:phone, GET /salla/orders
- Email: GET/PATCH /email/settings, POST /email/test, POST /email/send
- Google Reviews: GET /google-reviews, PATCH /google-reviews/settings
- AI Settings: GET /ai/settings/providers, PATCH /ai/settings/providers/:provider, POST /ai/settings/providers/:provider/test, GET /ai/settings/tasks, PATCH /ai/settings/tasks/:taskType, GET /ai/settings/models
- AI Actions: POST /ai/classify, POST /ai/suggest-reply, POST /ai/summarize, POST /ai/sentiment, POST /ai/improve-text, POST /ai/translate, POST /ai/detect-escalation
- Knowledge Base: GET/POST/PATCH/DELETE /knowledge-base/articles, GET /knowledge-base/files
- Copilot: GET/POST /copilot/conversations, GET/POST /copilot/conversations/:id/messages (SSE streaming)
- AI Dashboard: GET /ai/dashboard/stats
- Automation: GET/POST/PATCH/DELETE /automation/rules, GET /automation/templates, POST /automation/run
- Webhooks: GET/POST/PATCH/DELETE /webhooks
- API Keys: GET/POST/DELETE /api-keys
- Portal: POST /portal/lookup, POST /portal/reply, GET /portal/branding/:slug
- Widget: POST /widget/init, POST /widget/message, GET /widget/messages/:ticketId, GET /widget/config/:slug, GET /widget/embed.js

## Frontend Pages

- /login - Login page (dark theme, RTL)
- / - Dashboard with KPIs, charts, recent tickets
- /tickets - Ticket list with filters, search, detail panel + Sanad AI panel
- /departments - Department management
- /users - User management
- /inbox - WhatsApp inbox
- /reports - Advanced Reports & Analytics (real-time KPIs, heatmap, agent/dept perf, SLA, trends, backlog, forecast, CSV export)
- /settings - Company settings (tabs: general, brand, hours, WhatsApp, canned, security)
- /setup - First-time setup
- /ai-settings - AI provider & task routing configuration
- /knowledge-base - Knowledge base article management
- /copilot - Sanad AI copilot chat interface
- /ai-dashboard - AI usage tracking dashboard
- /automation - Automation rules management (templates, create/toggle/delete rules, manual run)
- /integrations - Webhooks, API keys, email settings, Salla, Google Reviews, portal info, widget embed code (7 tabs)
- /portal - Customer portal (public, no auth, bilingual AR/EN, ticket lookup by number+phone)

## AI Copilot "سند" (Sanad)

### Architecture
- Multi-model router (`ai-router.ts`): Routes tasks to Gemini/Claude/DeepSeek based on per-company config
- Default: All tasks use gemini-2.5-flash (cheapest)
- Gemini uses Replit AI Integrations (no API key needed)
- Claude/DeepSeek require admin-provided API keys stored in ai_provider_configs
- Token usage logged in ai_usage_logs for tracking

### AI Tasks
- classify: Auto-classify tickets (department, priority, category, tags)
- suggest_reply: AI reply suggestions using ticket context + knowledge base + canned responses
- summarize: Ticket conversation summary
- sentiment: Customer sentiment analysis (angry/neutral/satisfied)
- improve_text: Text improvement for agent replies
- translate: Translation
- detect_escalation: Auto-detect if ticket needs supervisor escalation
- copilot: Interactive chat assistant with streaming (SSE)

### Available Models
- Gemini: gemini-2.5-flash, gemini-2.5-pro, gemini-3-flash-preview, gemini-3-pro-preview, gemini-3.1-pro-preview
- Claude: claude-haiku-4-5, claude-sonnet-4-6, claude-opus-4-6
- DeepSeek: deepseek-chat, deepseek-reasoner

### Frontend Integration
- AI Settings page: Provider cards, task-model mapping table, test connection
- Knowledge Base page: CRUD articles that AI uses for context
- Copilot page: Chat interface with streaming, conversation history, suggested questions
- AI Dashboard: Usage stats, charts (by task, by provider, daily usage)
- Ticket Detail: Sanad panel with sentiment analysis, suggest reply, summarize buttons

### API Helper (Frontend)
- `artifacts/helpdesk/src/lib/api.ts`: Direct fetch helper with auth for AI endpoints (not in OpenAPI codegen yet)
- `apiFetch<T>(path, options)`: Authenticated JSON fetch
- `apiStream(path, body, onChunk, onDone)`: SSE streaming for copilot

## Design System

- RTL Arabic-first layout
- Dark theme: bg-[#0F172A], sidebar bg-[#111827]
- Primary color: #E85C36 (orange)
- Font: Tajawal (Arabic), system sans for Latin
- Component library: shadcn/ui components in artifacts/helpdesk/src/components/ui/

## Interactive Tour Guide

- TourProvider context in `artifacts/helpdesk/src/context/TourContext.tsx`
- TourGuide component in `artifacts/helpdesk/src/components/TourGuide.tsx`
- 6 steps: WhatsApp setup, Create department, Add agent, Test message, Business hours, Knowledge base
- Welcome modal on first admin login, completion modal after tour
- Tour state persisted in localStorage per user (`melen_tour_{userId}`)
- "Restart Tour" button in Settings page sidebar
- Auto-switches Settings tab when tour navigates to WhatsApp/hours steps
- Elements marked with `data-tour` attributes across pages

## Auth Flow

- JWT tokens stored in localStorage as "auth_token"
- custom-fetch.ts automatically injects Authorization header from localStorage
- AuthContext manages login/logout/user state
- ProtectedRoute redirects to /login if unauthenticated
- Vite dev server proxies /api to http://localhost:8080

## API Codegen

Run: `pnpm --filter @workspace/api-spec run codegen`
This generates:
1. `lib/api-client-react/src/generated/` — React Query hooks + fetch client
2. `lib/api-zod/src/generated/` — Zod schemas

Note: AI endpoints are NOT yet in OpenAPI spec. They use direct fetch via `lib/api.ts`.

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

- **Always typecheck from the root**: `pnpm run typecheck`
- **`emitDeclarationOnly`**: only `.d.ts` files during typecheck
- **Project references**: package A depending on B must list B in references
- **Express 5 params**: Route params are `string | string[]` — use `as string` cast for named params
- **Express handlers**: All response calls use explicit `return` for `noImplicitReturns` compliance
- **JWT verification**: Uses double cast `as unknown as { ... }` for payload extraction

## Root Scripts

- `pnpm run build` — typecheck + recursive build
- `pnpm run typecheck` — tsc --build --emitDeclarationOnly

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server on port 8080. Routes in `src/routes/`, uses `@workspace/api-zod` for validation and `@workspace/db` for persistence.

### `artifacts/helpdesk` (`@workspace/helpdesk`)

React + Vite frontend. Uses `@workspace/api-client-react` for API calls. Vite proxies /api to localhost:8080.

### `lib/db` (`@workspace/db`)

Drizzle ORM with PostgreSQL. Push schema: `pnpm --filter @workspace/db run push`

### `lib/api-spec` (`@workspace/api-spec`)

OpenAPI 3.1 spec + Orval codegen config.

### `lib/api-zod` (`@workspace/api-zod`)

Generated Zod schemas from OpenAPI spec.

### `lib/api-client-react` (`@workspace/api-client-react`)

Generated React Query hooks + custom fetch with auto-auth token injection.

### `lib/integrations-gemini-ai` (`@workspace/integrations-gemini-ai`)

Gemini AI integration via Replit AI Integrations proxy. Uses AI_INTEGRATIONS_GEMINI_BASE_URL + AI_INTEGRATIONS_GEMINI_API_KEY (auto-set).

### `scripts` (`@workspace/scripts`)

Utility scripts. Run via `pnpm --filter @workspace/scripts run <script>`.

## Automation Engine

- **Cron scheduler**: Runs every 15 minutes via `automation-scheduler.ts`
- **Trigger types**: ticket_created, ticket_updated, ticket_idle, ticket_no_customer_reply, sla_warning, sla_breached, customer_reply_after_close, new_customer, round_robin, escalation
- **7 built-in templates**: round_robin, auto_close, auto_reopen, welcome_message, escalation, sla_warning, idle_reminder
- **Manual trigger**: POST /automation/run executes all enabled rules immediately
- **Webhook dispatch**: HMAC-SHA256 signed payloads on ticket events (ticket.created/updated/closed/assigned, note.created, message.received/sent)
- **API keys**: SHA-256 hashed, `mk_` prefix, raw key shown once on creation

## Customer Portal & Chat Widget

- **Portal**: Public page at /portal, no auth required, bilingual AR/EN, customer looks up ticket by order_number+phone OR ticket_number+phone (toggle mode)
- **Widget**: Embeddable JS script via GET /widget/embed.js, creates chat-channel tickets, polling-based message refresh every 5s
- **Email Poller**: IMAP ingestion cron (every 5 minutes) in `email-poller.ts`, creates tickets from inbound emails per company
- **SSRF Protection**: Webhook dispatch validates URLs via DNS resolution + private IP blocking (RFC 1918, link-local, loopback, metadata)
- **Widget embed**: `<script src="{baseUrl}/api/widget/embed.js" data-company="melen"></script>`
