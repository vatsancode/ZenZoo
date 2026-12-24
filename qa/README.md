# QA kit (code sweep)

Test scripts for the code sweep in [docs/code-sweep-plan.md](../docs/code-sweep-plan.md). Nothing here changes product code. Everything runs against a **separate test database** (`zenzoo_test`) and a **second API on port 4100**, so your dev data (`zenzoo_dev`, API on 4000) is never touched.

## Run

From the repo root, in Git Bash:

```bash
bash qa/reset-db.sh            # fresh zenzoo_test with all migrations + a test platform admin
bash qa/start-api.sh           # test API on http://localhost:4100 (leave it running)
node qa/seed.mjs               # builds the test business; writes qa/results/seed.json
node qa/flows/00-smoke.mjs     # one sale + every tie-out check
```

Stop the test API before `reset-db.sh` (it drops the database).

## What is where

| Path | What |
|---|---|
| `reset-db.sh` | Drops and recreates `zenzoo_test`, applies migrations, adds `qa-platform@zenzoo.test`. |
| `start-api.sh` | Runs the real API code on port 4100 with the test database. |
| `seed.mjs` | Test business "QA Traders": Main (Tamil Nadu, GST on) and Branch (Karnataka, GST off); owner, Manager and Cashier roles and users; QA Bank account (₹1,00,000 opening); 12 products with 0/5/12/18% GST, some included, some added on top; suppliers; customers. |
| `lib/api.mjs` | Calls the API like the admin app (cookie sign-in). Logs every call. |
| `lib/db.mjs` | Read-only SQL against `zenzoo_test` for the tie-out checks. |
| `lib/tieouts.mjs` | T1 stock, T2 accounts, T4 customers, T5 sales, T6 sale batches (see `business-flows.md` section 3). |
| `flows/` | One script per module and flow. |
| `results/` | Seed ids, run output, per-module results. |
| `evidence/` | Screenshots from browser checks. |

## Test users (test database only)

| Who | Email | Password |
|---|---|---|
| Owner | qa-owner@zenzoo.test | QaOwner#2026 |
| Manager | qa-manager@zenzoo.test | QaManager#2026 |
| Cashier | qa-cashier@zenzoo.test | QaCashier#2026 |

## Re-run everything

With Docker running and `bash start-api.sh` running in another terminal:

    bash run-all.sh      # fresh test database, then M1..M10; one line per module

`fresh.sh` alone gives a fresh seeded database. Findings: `REPORT.md` (copy in `docs/code-sweep-findings.md`).
