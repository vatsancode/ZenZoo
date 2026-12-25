# Step F logic: signing in without internet

Status: **approved and built 25 Dec 2026. Not yet tried on a real tablet.** Covers item 5 of [pos-mvp-checklist.md](pos-mvp-checklist.md) (chunk 13), and the offline time limit (D3 in [offline-pos-plan.md](offline-pos-plan.md), chunk 14). Code facts checked 25 Dec 2026.

**Result of step F:** once the owner's PIN has worked online on a tablet, it keeps working there without internet, for up to 72 hours.

**Before:** `POST /pos/sign-in` was the only check. The signed-in person is kept in memory, so closing the app with no internet meant nobody could sell.

## Decided (25 Dec 2026)

- Warn after **24 hours** offline, stop after **72 hours**.
- **Owner PIN only** for now.
- A bill already open at hour 72 **can still be paid**.
- Sales that have not reached the server are **never deleted**, however long the till is offline.

## 1. Signing in

| Situation | What happens |
|---|---|
| Server answers | As today. A correct PIN also refreshes the tablet's saved copy. |
| Server can't be reached (no internet, timeout, server error) | The tablet checks the PIN against its saved copy. |
| Server says the PIN is wrong | Final. The saved copy is not tried. |
| No saved copy yet | "No internet. Connect once to sign in; after that your PIN works offline too." |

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
| 72 h or more | No offline sign-in and no new bills. A bill that already has items can be changed and paid. |

One answer from the server resets the count. The tablet adds the time up as it passes, so turning the clock back doesn't buy more time.

The time counts while the shop is shut too: after three closed days the tablet needs internet once before selling.

**Limit:** open bills are still kept in memory only (checklist item 4). If the app is closed after hour 72, an open bill is lost and sign-in needs internet.

### Unsent sales

- A sale is written to the tablet's database before the receipt shows, and leaves the upload queue only when the server says it has it.
- The 72-hour stop, app restarts, the 90-day clean-up, a changed PIN, and losing or repeating the pairing all leave unsent sales alone.
- They upload by themselves once online, with no PIN needed. After about 30 days offline the till must be paired again, to the **same store**; the sales then upload.
- Uninstalling the app, clearing its data, or losing or breaking the tablet **does** lose unsent sales. Check "waiting" is gone before doing any of these.

## 4. When the internet returns

Menu, customer and payment-method updates need a sign-in token, which an offline sign-in doesn't have. The app keeps the typed PIN in memory only and signs in with it quietly. This also renews the token after its 12 hours.

If the server refuses that PIN, the saved copy is deleted. No new bill can be started, and the till asks for the PIN once the open bills are finished.

## 5. Changed PIN

The till asks the server when the PIN was last set, using the till's pairing only (no PIN). If the date differs from the saved copy, the copy is deleted and the till asks for the new PIN once the open bills are finished. Until the till is next online, the old PIN keeps working (accepted, at most 72 hours).

## 6. What changed

| Where | Change |
|---|---|
| Server | Return the PIN's set date at sign-in, and from a till-only read. |
| Server | Fix: parallel requests can get past the wrong-PIN lockout. |
| Server | Keep the lockout count in the database, so a restart doesn't clear it (launch blocker 6). |
| Till | Save the copy, check it offline, lock after wrong tries. |
| Till | Record the signed-in person without a token, so sales are stamped with them. |
| Till | Last-contact time, warning, stop. |
| Till | Quiet sign-in when back online. |

The slow hash is PBKDF2 (10,000 rounds) from `@noble/hashes`, plain JavaScript with no native code. **Still to do:** time it on a real tablet (aim: about 1 second).

**Limit:** a 4-digit PIN has 10,000 combinations. Someone who extracts the saved hash can guess it. Secure storage and the slow hash make this harder, not impossible.

Tests: `pnpm --filter @zenzoo/pos test` (till) and `qa/flows/m11-till-pin.mjs` (server).

## 7. Cases to test on a tablet

1. App restarted with no internet: the PIN works, and the sale uploads later under the owner.
2. Brand new till with no internet.
3. Five wrong PINs offline, then restart the app.
4. 24 h and 72 h, including a tablet clock turned back.
5. PIN changed in admin while the till is offline.
6. Till switched off in admin while offline: it returns to pairing when next online, keeping unsent sales.
