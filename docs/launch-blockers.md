# Launch blockers (other than pagination)

Found 22 Dec 2026 by reading the code. Nothing here was run against a large dataset. Pagination is being fixed separately. Tick each one when fixed and checked; write the decision beside it.

**Must fix before a real shop uses it:** 1, 2, 3, 5, 7, 9, 10.

**Also must fix:** the 6 main till problems in [pos-crash-test-findings.md](pos-crash-test-findings.md) (25 Dec 2026).

---

## A. Looks real but isn't saved on the server

| # | Done | Problem | Where | Decision / fix |
|---|---|---|---|---|
| 1 | [ ] | **"My profile → Change password" does nothing.** It checks the form, says "Your password is changed", and changes nothing: the server has no route for a person changing their own password. (Corrected 22 Dec: an admin resetting *another* person's password in Settings → Users **is real**, and so is the platform owner's reset. The version in `users.ts` is dead code.) | `apps/admin/components/ProfileScreen.tsx:72`, `features/settings/users.ts:465` | |
| 1b | [ ] | **Anyone with Users: edit can reset the owner's password** and sign in as the owner. The server only checks the person exists in the business; it doesn't check their role. Also, an existing sign-in stays valid for up to 12 hours after a reset. | `server/api/src/capabilities/actions/resetUserPassword.ts` | |
| 2 | [ ] | **The audit log is fake.** It is an array in the browser, seeded with sample entries. The server has no audit log, so nobody can see who changed a price or cancelled a sale. | `apps/admin/lib/audit.ts:87` | |
| 3 | [ ] | **Employees and Slot management are demos.** Their data lives in the browser only, yet both are in the sidebar as if real. Hide them for launch, or build them. | `features/employees/employees.ts`, `features/slots/bookings.ts`, `businessHours.ts`, `serviceSetup.ts` | |
| 4 | [ ] | **My profile shows a made-up person, not whoever is signed in** (a hard-coded record), so "Your details" and "Save" are also fake. Same page as item 1. | `features/settings/users.ts` (`getUser`, `updateProfile`) | |

## B. Security

| # | Done | Problem | Where | Decision / fix |
|---|---|---|---|---|
| 5 | [ ] | **Admin sign-in has no lockout or rate limit.** Passwords can be guessed forever. Only the till PIN and the Claude connector are limited. | `server/api/src/app.ts` (`/auth/sign-in`) | |
| 6 | [x] | **Till PIN lockout is kept in server memory.** A restart clears it; it breaks with more than one server. | `server/api/src/pos/tillSignIn.ts` | Fixed 25 Dec: counted on the till's row in the database, before the PIN is checked. |
| 7 | [ ] | **Login cookie has no `secure` flag.** Needs `secure` on HTTPS. If admin and API are on different sites it also needs `sameSite: none`, or sign-in silently fails. | `server/api/src/app.ts:297` | |
| 8 | [ ] | **Allowed web address and API address default to `localhost`.** A missing setting fails silently instead of loudly. | `app.ts` (`FRONTEND_ORIGIN`, `POS_ORIGINS`); admin `NEXT_PUBLIC_API_URL` | |

## C. Slow or failing with real data

| # | Done | Problem | Where | Decision / fix |
|---|---|---|---|---|
| 9 | [ ] | **Dashboard loads every sale in the range** (up to 366 days), with all lines and batches, into memory, inside a transaction with Prisma's 5-second limit. A busy shop's dashboard will time out. The GST report loads a whole month the same way. | `capabilities/reads/getDashboard.ts`, `getGstReport.ts` | |
| 10 | [ ] | **Every read uses the 5-second transaction limit.** Only `listSalesPage` raises it (30 s). Unbounded lists (products, catalogue, stock) will fail once the catalogue is big. | `server/api/src/shared/tenantContext.ts` | |

## D. Running it for real

| # | Done | Problem | Decision / fix |
|---|---|---|---|
| 11 | [ ] | `/health` doesn't check the database, so a dead database still looks healthy. | |
| 12 | [ ] | No backups, no HTTPS set-up, no error monitoring (only `console.error`), no written migration or deploy routine. | |

---

## Checked and fine (no action)

- Indexes on sales, sale items, variants, sellables, customers exist.
- Till catalogue and customer sync are already paged by cursor.
- Dashboard days follow the shop's time zone.
- Receipt numbers are locked so two tills can't clash.
- Unexpected errors return a safe "try again" instead of crashing the server.
