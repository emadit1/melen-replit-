# إنشاء/تحديث جداول PostgreSQL حسب مخطط Drizzle (مرة بعد clone أو تغيير المخطط)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (-not $env:DATABASE_URL) {
  Write-Host "ضبط DATABASE_URL أولاً، مثال:" -ForegroundColor Yellow
  Write-Host '  $env:DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/helpdesk"' -ForegroundColor Gray
  exit 1
}

Write-Host "Applying schema to database (drizzle-kit push)..." -ForegroundColor Cyan
corepack pnpm --filter @workspace/db push
Write-Host "Done." -ForegroundColor Green
