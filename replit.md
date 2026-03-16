# Melen HelpDesk

## Overview

Arabic-first customer support SaaS system. pnpm workspace monorepo using TypeScript. Multi-tenant with company_id on every table. JWT auth with bcrypt passwords.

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
│   └── db/                 # Drizzle ORM schema + DB connection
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
8. settings - Company settings (key/value)
9. attachments - File attachments
10. audit_logs - Activity audit trail
11. canned_responses - Preset reply templates

## API Routes

All under `/api` prefix:
- Auth: POST /auth/login, POST /auth/setup, GET /auth/me, POST /auth/logout
- Tickets: CRUD /tickets, PATCH /tickets/:id/status, PATCH /tickets/:id/assign
- Notes: GET/POST /tickets/:id/notes
- Departments: CRUD /departments
- Users: CRUD /users
- Dashboard: GET /dashboard/stats
- Notifications: GET/PATCH /notifications
- WhatsApp: POST /wa/send, POST /wa/webhook
- Settings: GET/PATCH /settings
- Attachments: POST /attachments
- Audit Logs: GET /audit-logs
- Canned Responses: CRUD /canned-responses
- Salla: GET /salla/orders/:phone

## Frontend Pages

- /login - Login page (dark theme, RTL)
- / - Dashboard with KPIs, charts, recent tickets
- /tickets - Ticket list with filters, search, detail panel
- /departments - Department management
- /users - User management
- /inbox - WhatsApp inbox
- /reports - Reports
- /settings - Company settings
- /setup - First-time setup

## Design System

- RTL Arabic-first layout
- Dark theme: bg-[#0F172A], sidebar bg-[#111827]
- Primary color: #E85C36 (orange)
- Font: Tajawal (Arabic), system sans for Latin
- Component library: shadcn/ui components in artifacts/helpdesk/src/components/ui/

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

### `scripts` (`@workspace/scripts`)

Utility scripts. Run via `pnpm --filter @workspace/scripts run <script>`.
