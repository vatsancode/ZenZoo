#!/usr/bin/env bash
# Fresh database, then every module in order on the same data (like a real week of use).
set -uo pipefail
cd "$(dirname "$0")"
bash fresh.sh
for f in flows/m1-pricing.mjs flows/m2-setup.mjs flows/m3-purchases-stock.mjs flows/m4-returns-customers.mjs flows/m5-till-upload.mjs flows/m6-money-reports.mjs flows/m7-roles-stores.mjs flows/m8-loopholes.mjs flows/m9-busy-dashboard.mjs flows/m10-expenses-purchases.mjs flows/m11-till-pin.mjs flows/m12-same-moment.mjs flows/m13-till-keys.mjs flows/m14-kitchen-orders.mjs flows/m15-table-orders.mjs flows/m16-table-tablets.mjs "$@"; do
  name=$(basename "$f" .mjs)
  node "$f" > "results/${name}-run.txt" 2>&1
  echo "$name: exit $? | $(grep -c '^PASS' "results/${name}-run.txt") pass | $(grep -c '^BUG' "results/${name}-run.txt") bug | $(grep -c '^FAIL' "results/${name}-run.txt") tie-out fail"
done
