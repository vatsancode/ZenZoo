#!/usr/bin/env bash
# Drops and recreates zenzoo_test, applies every migration, and adds a platform admin for the tests.
# Never touches zenzoo_dev. Stop the test API (port 4100) first.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PG="docker exec -i zenzoo-postgres-1 psql -U postgres -v ON_ERROR_STOP=1"
$PG -c "DROP DATABASE IF EXISTS zenzoo_test WITH (FORCE)"
$PG -c "CREATE DATABASE zenzoo_test"
SUPER_URL=$(grep '^DATABASE_URL' "$ROOT/prisma/.env" | cut -d'"' -f2)
cd "$ROOT"
DATABASE_URL="${SUPER_URL/\/zenzoo_dev/\/zenzoo_test}" pnpm exec prisma migrate deploy >/dev/null
HASH=$(cd "$ROOT/server/api" && ./node_modules/.bin/tsx src/scripts/hash-password.ts 'QaPlatform#2026')
$PG -d zenzoo_test -c "INSERT INTO platform_admins (email, password_hash) VALUES ('qa-platform@zenzoo.test', '$HASH')"
echo "zenzoo_test ready"
