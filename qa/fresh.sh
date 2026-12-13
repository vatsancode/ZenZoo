#!/usr/bin/env bash
# Fresh test database + seed, with the test API left running (it reconnects by itself).
set -euo pipefail
cd "$(dirname "$0")"
bash reset-db.sh >/dev/null 2>&1
# The running API keeps old connections to the dropped database; knock until it reconnects.
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X POST localhost:4100/auth/sign-in -H "content-type: application/json" -d '{"email":"qa-platform@zenzoo.test","password":"QaPlatform#2026"}')
  [ "$code" = "200" ] && break
  node -e "setTimeout(()=>{},1000)"
done
node seed.mjs >/dev/null
echo "fresh database seeded"
