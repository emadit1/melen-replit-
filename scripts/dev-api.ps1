# تشغيل الـ API (عدّل DATABASE_URL و JWT_SECRET)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

if (-not $env:DATABASE_URL) {
  Write-Host "ضبط DATABASE_URL أولاً (انظر .env.example)" -ForegroundColor Yellow
  exit 1
}
if (-not $env:JWT_SECRET) {
  $env:JWT_SECRET = "dev-only-jwt-secret-min16"
  Write-Host "استخدام JWT_SECRET افتراضي للتطوير" -ForegroundColor DarkYellow
}
$env:PORT = if ($env:PORT) { $env:PORT } else { "8080" }
$env:NODE_ENV = "development"

Write-Host "Starting API on port $($env:PORT)..." -ForegroundColor Cyan
Set-Location (Join-Path (Split-Path -Parent $PSScriptRoot) "artifacts\api-server")
corepack pnpm exec tsx ./src/index.ts
