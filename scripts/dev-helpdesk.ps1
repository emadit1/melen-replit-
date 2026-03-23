$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

$env:PORT = if ($env:PORT) { $env:PORT } else { "5173" }
Write-Host "Starting Helpdesk (Vite) on port $($env:PORT)..." -ForegroundColor Cyan
corepack pnpm --filter ./artifacts/helpdesk dev
