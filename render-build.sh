#!/usr/bin/env bash
set -o errexit

corepack enable
corepack prepare pnpm@latest --activate

pnpm install --frozen-lockfile

# Build frontend
pnpm --filter ./artifacts/helpdesk build

# Build backend
pnpm --filter ./artifacts/api-server build

# Push database schema
pnpm --filter @workspace/db push
