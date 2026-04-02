# تشغيل الـ API من جذر المشروع (يحمّل `.env` تلقائياً عبر load-env).
# الاستخدام من جذر الريبو:
#   .\scripts\dev-api.ps1
# أو مع تعيين يدوي لـ DATABASE_URL:
#   $env:DATABASE_URL="postgresql://user:pass@127.0.0.1:5432/helpdesk"; .\scripts\dev-api.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $env:PORT) { $env:PORT = "8080" }

if (Get-Command corepack -ErrorAction SilentlyContinue) {
  corepack pnpm --filter @workspace/api-server exec tsx ./src/index.ts
} else {
  npx pnpm@9 --filter @workspace/api-server exec tsx ./src/index.ts
}
