# Kitchen orders

A till sends the items of an open bill to a kitchen screen. The kitchen ticks them off, and the till marks them served. Read this before working on any part of it.

## Status

- [x] **Server** (26 Dec 2026): tables, store setting, tablet type, routes, push connection. Tests: `qa/flows/m14-kitchen-orders.mjs`.
- [x] **Admin** (26 Dec 2026): "Turn on kitchen orders" under Stores, and Till or Kitchen screen when adding a device under POS devices.
- [x] **Till** (26 Dec 2026): Send to kitchen, status on each bill, Mark served, paid bills that stay until served. Tests: `apps/pos/test/kitchen*.test.ts`. Not yet tried on a real tablet.
- [x] **Kitchen screen** (26 Dec 2026): a mode in the till app, on its own tablet, with a category filter (below). Tests: `apps/pos/test/kitchenBoard.test.ts`. Not yet tried on a real tablet.
- [x] **Serving one dish at a time** (26 Dec 2026): Serve on each ready dish. Needs the migration `20261230000000_kitchen_item_served` before the new server, and the new server before the new app. Not yet tried on a real tablet.
- [ ] **Outage:** a warning on the till, and a printed ticket instead (item 9 of [todo-next.md](todo-next.md)).

## What was decided

- Sent > Preparing > Ready > Served. The kitchen starts and ticks, the till sends, cancels and serves.
- Cooks tick each item. The last tick makes the order ready; "Mark ready" ticks the rest. Ticks can be taken back.
- Ticks only, no line through the item's name.
- Every "Send to kitchen" is its own ticket: "Order 2" of Table 7.
- A kitchen tablet has no PIN, and reaches nothing but kitchen orders: no prices, sales or customers.
- Kitchen orders never touch money or stock. Paying doesn't close an order, serving does.
- New orders are pushed to the tablets, not asked for every few seconds.

## Several kitchens in one store

Every kitchen screen gets every order. A filter **on the tablet** chooses which categories it shows, so there is nothing to set up in Admin.

- The tablet remembers the categories it **hides**, not the ones it shows, so a new category appears until someone hides it. Dishes without a category always show.
- The names to choose from come with the orders (`categories`), because a kitchen tablet can't read the menu.
- A ticket's column goes by the dishes on that screen: it can be Ready there while the other kitchen still cooks.
- The filter in use is always visible at the top, with one tap to show everything.
- A ticket with hidden dishes says so: "+ 2 dishes in another kitchen". One with nothing to show isn't there.
- "Start preparing" and "Mark ready" name the dishes on that screen, so they never touch another kitchen's.

## Rules on the till

- Every change is saved on the tablet first (`services/local-db/kitchenOrders.ts`), then sent in the order it was made (`services/kitchen/kitchenSync.ts`). An order made offline shows "Waiting for internet" and goes out by itself.
- A sent line can't be edited, only cancelled whole. More of the same dish becomes a new line. A sent dish that has since sold out doesn't block payment.
- An order can be marked served before the kitchen says it is ready.
- Each ready dish has its own Serve button, in place of the bin so cooked food isn't cancelled by mistake. "Mark all served" does the whole order. The order closes when its last dish is served, or when the only ones left are cancelled.
- A served dish can't be cancelled, only taken off the bill. Voiding a bill cancels only the dishes that are not out yet.
- Charging a bill with unsent items asks first: "Only charge" or "Send and charge".
- The sale and "paid" are saved together. The paid bill then stays on the tabs, and can't be charged again.
- With the store setting off, nothing of this shows. Orders already sent can still be finished.

## Rules on the kitchen screen

- Which screen a tablet opens is decided by what Admin added it as (`type`, saved when pairing). There is no switch in the app, but Settings in its menu has "Disconnect this tablet": it then asks for a new code, which decides the store and type (`features/pairing/disconnectService.ts`; needs the new server first).
- A tap shows at once and is sent after. Taps not sent yet, the last orders and the filter are kept on the tablet (`services/kitchen/kitchenBoard.ts`), so a restart or an outage loses none.
- Dishes can be ticked after "Start preparing". Tapping a tick takes it back, on a ready ticket too.
- A served dish says so and can't be unticked. A ticket leaves the screen once all the dishes it shows are served, also when another kitchen still cooks the rest.
- An order not ready after 15 minutes shows its time in red.
- A two-note chime rings once when new orders arrive for that screen (`services/sound/newOrderSound.ts`), also for ones that arrive after an outage. It stays quiet for ticks, cancellations, another kitchen's orders and whatever is there when the app opens. It follows the tablet's media volume.
- The chime needs an app installed with `expo-audio` in it. An older app that gets this code as an update stays silent.
- With no connection the screen says that new orders can't arrive.
- Three columns side by side from 840 wide, one at a time with tabs on anything narrower.
- Sales left unsent on a till that is paired again as a kitchen screen stay on the tablet until it is a till again. Pairing says so.
- The connection, retries and one-minute check are shared with the till (`services/kitchen/follower.ts`).

## Rules on the server

- An order nobody marked as served goes away 30 minutes after it is both ready and paid.
- A fully cancelled order stays on the kitchen screen for 10 minutes. A cancelled item stays on its ticket.
- No order stays open longer than 24 hours, so a lost or reset till can't leave one there for good.
- These are applied when orders are read (`capabilities/kitchen/status.ts`). Nothing is deleted.

## Routes

Table tablets, and whose order it is once a bill went to the counter: [table-orders.md](table-orders.md). All need the tablet's pairing token. The other kind of tablet gets 403 `WRONG_DEVICE`, never 401, which would make it forget its pairing.

| Who | Route | What |
|---|---|---|
| All | `GET /pos/kitchen/orders` | Open orders. A till or table tablet gets its own, a kitchen the whole store's |
| Both | `GET /pos/kitchen/events` | The push connection |
| Till, table | `POST /pos/kitchen/orders` | Send an order |
| Till, table | `POST /pos/kitchen/orders/:id/served` | Mark served |
| Till, table | `POST /pos/kitchen/orders/:id/items/served` `{ itemIds }` | Mark some dishes served; the last one serves the order |
| Till | `POST /pos/kitchen/orders/:id/cancel` `{ itemIds }` | Cancel items |
| Till | `PUT /pos/kitchen/bills/:billId` `{ name?, paid? }` | The bill was renamed or paid |
| Kitchen | `POST /pos/kitchen/orders/:id/start` `{ itemIds }` | Start preparing the dishes on that screen |
| Kitchen | `PUT /pos/kitchen/orders/:id/items/:itemId` `{ done }` | Tick, or take a tick back |
| Kitchen | `POST /pos/kitchen/orders/:id/ready` `{ itemIds }` | Tick the dishes on that screen |

- Every change can be sent again safely. 400, 404 and 409 mean sending it again won't help; 503 means try later.
- The till's routes need only the pairing, not the PIN session, like the sales upload: an order queued during an outage must arrive after the session ran out.
- `heldSeconds` on an order says how long it waited on the till. A time would be wrong whenever the tablet's clock is.

## The push connection

Server-sent events. It only says "changed"; the tablet then fetches the orders, so a missed message loses nothing. It says it once on connecting too. The server closes it after 15 minutes and the tablet connects again.

The app also fetches about once a minute in case a connection died unnoticed, and disconnects while the kitchen screen is closed.

Connections are kept in the API's memory, which is right for the one API server there is today. A second one would need changes passed between them (see `server/api/src/events/README.md`).
