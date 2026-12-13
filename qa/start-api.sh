#!/usr/bin/env bash
# Starts a second copy of the API on port 4100 against the zenzoo_test database.
# Product code is run as-is; only environment variables differ from your dev API.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEV_URL=$(grep '^DATABASE_URL' "$ROOT/server/api/.env" | cut -d'"' -f2)
export DATABASE_URL="${DEV_URL/\/zenzoo_dev/\/zenzoo_test}"
export PORT=4100
export JWT_SECRET="qa-only-secret-not-for-production-$(hostname)"
export FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-http://localhost:3100}"
export POS_ORIGINS="http://localhost:8181"
cd "$ROOT/server/api"
exec ./node_modules/.bin/tsx src/index.ts
