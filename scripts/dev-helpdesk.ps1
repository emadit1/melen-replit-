# واجهة Vite — المنفذ الافتراضي 5173 (لا يستخدم `PORT` حتى لا يتعارض مع الـ API على 8080).
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if (Get-Command corepack -ErrorAction SilentlyContinue) {
  corepack pnpm dev:helpdesk
} else {
  npx pnpm@9 dev:helpdesk
}
