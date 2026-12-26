# Table orders

Several tablets take orders at the tables, and one counter takes the money. A **Table orders** tablet runs the same till app without Sales, Catalogue or Charge. Its bills go to the counter till, which charges them and prints. Read this before working on any part of it, with [kitchen-orders.md](kitchen-orders.md).

## What was decided

- One bill, one owner. The table tablet owns a bill until it is sent, then the counter does. Nobody else can change it.
- The counter doesn't see a table's bill before it is sent.
- A table tablet never takes payment, and the server refuses a sale from one.
- It signs in with the same PIN as the till for now. Waiters with their own PIN come later.
- No discounts on a table tablet. A dish the kitchen already has can only be cancelled at the counter, and so can the whole bill.

## How a bill moves

| Status on the server | Who has it | What can happen next |
|---|---|---|
| `waiting` | On every counter's "To pay" list | A counter opens it, or the table takes it back |
| `open` | The one counter that opened it | Paid, voided, or sent back to the table |
| `returned` | Its table: the counter gave it back | The table tablet picks it up |
| `taken` | The table tablet, as if it was never sent | Changed and sent again |
| `paid`, `voided` | Nobody | Nothing: it is finished |

- Opening a bill needs the internet, because the server decides who gets it. Two counters tapping at once: one gets it, the other is told who has it. Once open, it can be paid during an outage like any other bill.
- Each send has a `version`. A late or repeated message about an earlier send changes nothing.
- "Take back" needs the internet too: without an answer the counter may already have the bill.
- A bill whose counter was switched off in Admin can be opened by another one. If the first comes back, it loses its copy instead of charging the bill again.
- A tablet that was switched off and paired again can still finish what it had: a till can report a bill it was paid for, and a table tablet can send a bill it had taken back.
- A bill sent back to a table tablet that was switched off shows on the "To pay" list.

## Why it goes through the kitchen's queue

Bill changes wait in the same queue on the tablet as kitchen changes (`kitchen_queue`), sent strictly in order. So the counter never gets a bill before the kitchen orders made from it. Otherwise its dishes would look unsent, and "Send and charge" would cook them twice. Opening a bill also brings its kitchen orders along, saved in the same step.

The kitchen orders of a sent bill belong to both tablets: either can mark a dish served. Once a counter pays, the server marks all of the bill's orders as paid.

## When the internet is down

The table tablet says "Not sent yet" and tells the waiter to go to the counter. The counter types the bill in by hand. The waiter then taps **Counter charged it**, so the waiting copy never arrives and can't be charged a second time.

## Same table twice

A bill needs a table name before it can be sent. When someone types a name that another tablet is already using, the tablet warns, but doesn't stop them. It only knows about bills that were sent to the kitchen or the counter.

## Routes

| Who | Route | What |
|---|---|---|
| Table, till | `GET /pos/kitchen/orders` | Also carries `tableBills`: a table's own sent bills, or everything a counter can charge |
| Table | `GET /pos/table-bills/:id` | What became of one that is no longer on the list |
| Table | `PUT /pos/table-bills/:id` | Send a bill, or send it again after taking it back |
| Table | `POST /pos/table-bills/:id/take-back` `{ version }` | Get it back; also stops a copy still on its way |
| Till | `POST /pos/table-bills/:id/open` | Claim it. Answers with the bill and its kitchen orders |
| Till | `POST /pos/table-bills/:id/send-back` `{ version, name, lines }` | Give it back to the table |
| Till | `POST /pos/table-bills/:id/close` `{ version, outcome, reason? }` | It was paid or voided |

A table tablet may also sign in, read the catalogue, send to the kitchen and mark dishes served. Customers, payment methods, sales and cancelling answer 403 `WRONG_DEVICE`.

## Putting it live

In this order: the migration, the new server and Admin, then the new app on **every** till and table tablet. An older app is refused when it tries to pair as a table tablet, because it would show Charge.

## Tests

- `qa/flows/m15-table-orders.mjs`: the server.
- `apps/pos/test/tableBills.test.ts`: one tablet, with a pretend server.
- `qa/flows/m16-table-tablets.mjs`: three table tablets and two tills with the app's own code, on a bad connection and killed at random. Every bill must be paid once, with the right dishes. Its tablets need Node 22 (`M16_NODE`).

Not yet tried on a real tablet.
