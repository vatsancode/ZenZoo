# Step F logic: signing in without internet

Status: **draft, not approved, not built.** Covers item 5 of [pos-mvp-checklist.md](pos-mvp-checklist.md) (chunk 13), and the offline time limit (D3 in [offline-pos-plan.md](offline-pos-plan.md), chunk 14). Code facts checked 25 Dec 2026.

**Result of step F:** once the owner's PIN has worked online on a tablet, it keeps working there without internet, for up to 72 hours.

**Today:** `POST /pos/sign-in` is the only check. The signed-in person is kept in memory, so closing the app with no internet means nobody can sell.

## Decided (25 Dec 2026)

- Warn after **24 hours** offline, stop after **72 hours**.
- **Owner PIN only** for now.

## 1. Signing in

| Situation | What happens |
|---|---|
| Server answers | As today. A correct PIN also refreshes the tablet's saved copy. |
| Server can't be reached (no internet, timeout, server error) | The tablet checks the PIN against its saved copy. |
| Server says the PIN is wrong | Final. The saved copy is not tried. |
| No saved copy yet | "Connect to the internet to sign in for the first time." |

The saved copy holds a salted, slow hash of the PIN, the person's id, name and role, and the date the PIN was set. It lives in secure storage. The PIN itself is never saved. Unpairing the till deletes the copy.

## 2. Wrong tries offline

- 5 wrong tries lock the till for 1 minute, the next 5 for 5 minutes, then 15 minutes each time.
- The count is saved on the tablet, so restarting the app doesn't reset it.
- A correct PIN clears it.

## 3. The 24 and 72 hours

Counted from the last time the server answered this till (any successful request, including a sales upload).

| Offline for | What happens |
|---|---|
| Under 24 h | Nothing changes. |
| 24 h or more | A warning on Sign in and Billing, with the time left. |
| 72 h or more | No sign-in and no new bills: "Connect to the internet to keep selling." Saved sales stay on the tablet and upload as usual. |

One answer from the server resets the count. The tablet also keeps the latest time it has seen, so turning the clock back doesn't buy more time.

**To decide:** can a bill already open at hour 72 be paid? Suggested: yes, because the customer is waiting.

## 4. When the internet returns

Menu, customer and payment-method updates need a sign-in token, which an offline sign-in doesn't have. The app keeps the typed PIN in memory only and signs in with it quietly. This also renews the token after its 12 hours.

If the server refuses that PIN, the saved copy is deleted and the till asks for the PIN once the current bill is finished.

## 5. Changed PIN

The till asks the server when the PIN was last set, using the till's pairing only (no PIN). If the date differs from the saved copy, the copy is deleted. Until the till is next online, the old PIN keeps working (accepted, at most 72 hours).

## 6. Changes needed

| Where | Change |
|---|---|
| Server | Return the PIN's set date at sign-in, and from a till-only read. |
| Server | Fix: parallel requests can get past the wrong-PIN lockout. |
| Server | Keep the lockout count in the database, so a restart doesn't clear it (launch blocker 6). |
| Till | Save the copy, check it offline, lock after wrong tries. |
| Till | Record the signed-in person without a token, so sales are stamped with them. |
| Till | Last-contact time, warning, stop. |
| Till | Quiet sign-in when back online. |

The slow hash library is chosen at build time and timed on a real tablet (aim: under 1 second). A native library needs a new app build.

**Limit:** a 4-digit PIN has 10,000 combinations. Someone who extracts the saved hash can guess it. Secure storage and the slow hash make this harder, not impossible.

## 7. Cases to test

1. App restarted with no internet: the PIN works, and the sale uploads later under the owner.
2. Brand new till with no internet.
3. Five wrong PINs offline, then restart the app.
4. 24 h and 72 h, including a tablet clock turned back.
5. PIN changed in admin while the till is offline.
6. Till switched off in admin while offline: it returns to pairing when next online, keeping unsent sales.
