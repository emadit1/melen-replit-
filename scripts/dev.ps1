# تشغيل الواجهة — الـ API يُشغَّل تلقائياً مع Vite (انظر vite-plugin-start-api.ts)
# الاستخدام من جذر المشروع: .\scripts\dev.ps1

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (Get-Command pnpm -ErrorAction SilentlyContinue) {
  pnpm dev
} else {
  npx pnpm@9 dev
}
