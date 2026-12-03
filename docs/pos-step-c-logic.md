# Step C logic: the till uploads its sales

Status: **approved and built 2 Dec 2026.** This is the scope of the feature. Covers chunk 10 of [pos-sales-chunks.md](pos-sales-chunks.md). Code facts checked 1 Dec 2026. The server side is [pos-step-b-logic.md](pos-step-b-logic.md).

**Result of step C:** saved sales reach the server by themselves, with as little traffic as possible, and the cashier can see anything still waiting or needing attention.

**The rules behind it:** selling never waits for the upload. A sale leaves the queue only when the server says it has it. Sending twice is always safe.

---

## 1. When the till uploads

**Story:** Asha sells through a patchy afternoon. She never presses "upload".

| Moment | Why |
|---|---|
| A sale is saved (after 2 seconds) | Normal sales arrive almost at once; quick sales in a row travel together. |
| The app starts, or returns to the screen | Sales left from before go first. |
| The internet comes back | Uses the network library already in the app. |
| Every 60 seconds | Catches anything the other moments missed. |
| **Send now** is tapped | Skips any waiting time. |

- **No PIN needed.** The till's pairing is enough.
- **Nothing waiting means no request.**
- **Only while the app is open.** Nothing uploads in the background when it is closed.

---

## 2. One upload round

1. **Only one runs at a time.** A trigger during a round asks for one more round after it.
2. If the till is not paired, stop.
3. Take the oldest waiting sales that are due and belong to **this till's store**, up to 20 and about 500 KB. One larger sale goes alone.
4. Mark them "sending".
5. Send them. Give up waiting after 60 seconds.
6. Apply each result (section 3).
7. If more sales are due, go again at once. Otherwise stop.

Sales that arrive while a request is on its way form the next batch, so a busy till sends fewer, fuller requests by itself.

---

## 3. What each answer does

Results come back in the order sent.

| Server says | Upload queue | Sale on the till |
|---|---|---|
| `saved` | Removed | **Uploaded**; the server's number and flags are kept |
| `already_saved` | Removed | **Uploaded** |
| `held` | Removed (the server has a copy) | **Needs attention**, with the reason |
| `rejected` | Kept, not sent again by itself | **Needs attention**, with the reason |
| `retry` | Kept, sent later | Waiting |
| No result for a sale | Kept, sent later | Waiting |

Both places change in one local step.

---

## 4. When the request itself fails

| Failure | Logic |
|---|---|
| No internet, server down, 60 seconds passed | All stay waiting. Try after 5s, 10s, 20s, 40s... up to 5 minutes, each varied a little so tills don't return together. |
| Too slow (60 seconds) | Also halve the batch size. |
| Server error (5xx) | Same waiting times. |
| Too many requests (429) | Wait as long as the server says. |
| Upload too large (413) | Halve the batch. A single sale that is still too large goes to **needs attention**. |
| Body unreadable (400) | Send one at a time to find the bad sale; it goes to **needs attention**. |
| Till switched off (401) | The app already returns to pairing. Sales stay on the tablet. |

- The batch size grows back towards 20 after each successful round.
- The internet returning, or **Send now**, resets the waiting time.
- A sale answered `retry` waits on its own (same steps), so **one stuck sale never blocks the rest**.

---

## 5. What the cashier sees

**A status button** beside the menu button on the billing screen. It is hidden when everything is uploaded.

| State | Button |
|---|---|
| Sales waiting | "3 waiting" |
| Sending | "Sending..." |
| Anything needing attention | "1 needs attention", in the warning colour |

**Tapping it** opens a list with each sale's receipt number, time, total and state:

- Waiting sales, and when the till will try next.
- **Send now**.
- Sales needing attention, with the reason.
- **Send again** on a rejected sale, for after the cause is fixed. A held sale has no such button.

No sale can be deleted from the till.

---

## 6. Awkward cases

| Case | What happens |
|---|---|
| App closes while sending | Those sales return to waiting at the next round; the server answers `already_saved` if it has them. |
| Reply lost | Same: sent again, never saved twice. |
| Sales saved by step A, before step C existed | Uploaded like any other. |
| Till paired again to the **same** store | Waiting sales upload. |
| Till moved to **another** store | The old store's sales are not sent. The list shows "Made for another store". They upload if the till returns. |
| Tablet clock moved back | A waiting time more than 5 minutes ahead is ignored. |
| Server not yet updated | Answers `retry`; sales wait. |
| Storage error while applying results | Sales stay queued and are sent again. |
| Long outage, hundreds of sales | Sent oldest first, 20 at a time, without pausing between successful rounds. |
| A new sale during a round | Saved as usual; it goes in a later batch. |

---

## 7. Tests that prove it

1. Every row of sections 3 and 4, with a stand-in server that can fail on demand.
2. The real till queue code against the real server: 100 sales offline, then online; each appears once.
3. Replies dropped after the server saved: still once each.
4. App stopped mid-round; restarted.
5. One stuck and one rejected sale among good ones.
6. Two triggers at once never send the same sale in parallel.
7. Another store's sales stay put.
8. On the tablet: flight mode, sell, reconnect, watch the button.

---

## 8. Files

| Area | Change |
|---|---|
| Till storage | New step: server number, flags and reason on `local_sales`; queue functions per result. |
| Till sync | New uploader in `services/sync`, started with the app. |
| Till API | A time limit on upload requests. |
| Till screens | Status button and list; saving a sale wakes the uploader. |
| Server | No change. |

## Not in step C

Sales history and reprint (step D), uploading while the app is closed, warnings after a long outage or before unpairing (chunk 14), the admin screen for flags and held sales (chunk 15).

---

## Answers (accepted 2 Dec 2026)

1. The status button sits beside the menu and is hidden when everything is uploaded.
2. The cashier may tap **Send again** on a refused sale.
3. The till uploads only while the app is open.

## Settled while building

| Point | What the code does |
|---|---|
| A sale that fell due while a round was finishing | Gets its own turn at once. Before this was found by testing, it waited for the next minute tick. |
| A damaged saved copy | Set aside as "needs attention" (unreadable) so it can't spoil the sales beside it. |
| A request that fails or times out | Releases its sales to waiting; the waiting time for the connection is shared, the one for a `retry` sale is its own. |
| The speed limit | The server allows each till 60 uploads a minute, so a till told to wait by a 429 waits as long as it says. |
| Store of a queued sale | Saved with the sale; sales from step A get it from their saved copy the first time the uploader runs. |
