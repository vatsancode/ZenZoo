# Store address and phone

11 Dec 2026. Plan agreed (see Settled), nothing built. Comes **before** [admin bill printing](admin-bill-printing-plan.md), which prints this address and phone on every bill.

## Today

- A store has only a name, code and type.
- Only a GST store has an address: one free-text box in its GST details, saved with each GST sale.

## The fields

| Field | Example | Rule |
|---|---|---|
| Address line 1 | 12 Main Road | Required, up to 100 characters |
| Address line 2 | Near bus stand, Anna Nagar | Optional, up to 100 |
| City | Chennai | Required, up to 60 |
| State | Tamil Nadu | Picked from a list of Indian states |
| PIN code | 600040 | Required, 6 digits |
| Phone | 98400 12345 | Optional, one number, any country: 6 to 15 digits, with an optional + |
| Email | shop@example.com | Optional. Printed on A4 bills only |

On a bill:

```
12 Main Road, Near bus stand, Anna Nagar
Chennai, Tamil Nadu 600040
Ph: 98400 12345
```

A4 bills add the email, when there is one.

## Where it's entered

| Screen | Change |
|---|---|
| Super admin → **Create a tenant** | The same fields under "Main store name" and "Store code", in a **Main store** section. Same rules. |
| Settings → Stores → **Create store** | The fields above, under name, code and type. Address line 1, city, state and PIN are required; line 2, phone and email are optional. |
| A store's menu | "Rename store" becomes **Edit store**: name, address, phone and email. Code and type stay fixed, as today. |
| Stores list | A new column shows the city. A store without an address shows "Add address". |
| GST popup | **Same as store address** switch, on to start. Turn it off to type a different registered address. |

## Stories

| Story | What happens |
|---|---|
| New store | The address is required and the phone is asked when it is created. |
| New tenant | Super admin fills in the main store's address and phone with the tenant. The owner can change them later in Edit store. |
| Tenant made before this | Its stores are blank; the owner sees "Add address". |
| Store made before this | Blank. "Add address" in the list; it prints with no address until filled in. |
| Address, phone or email changed later | New bills show the new ones. Every old bill keeps what it was made with. |
| GST store, same address | The GST bill uses the store address. Changing the store address changes the GST address too. |
| GST store, different registered address | The switch is off; the GST bill uses the typed one. |
| GST store made before this | Its typed GST address is kept, with the switch off. |
| GSTIN state differs from the store's state | A warning under the state, not a block (a shop can be registered elsewhere). |
| Wrong PIN or phone typed | Save is refused, with the reason under the field. |

## Database

- `stores` gets: address line 1, address line 2, city, state, PIN code, phone, email, and "GST address same as store".
- Every admin sale saves a copy of its address (one line of text), phone and email when it is made, so a reprint never changes. There is one address on a sale: the GST address on a GST sale (the store's own while "same as store address" is on), the store's address otherwise. Till sales save none: the till prints its own receipt.
- The database step that makes a new tenant and its main store also takes the address and phone.
- One set of checks (PIN, phone, email, state) is shared by Admin and the server, and by all three places a store is made or edited.

## Chunks

| # | Chunk | Check afterwards | Status |
|---|---|---|---|
| 1 | Database fields; server saves and checks them on create and edit | Tests: wrong PIN, phone or email refused; old stores still load | Built, not committed |
| 2 | Admin: Create store and Edit store forms; city column | Add a store, edit an old one | Built, tried in the browser, not committed |
| 3 | Super admin: main store address and phone in Create a tenant | Create a tenant and see its store's address |  |
| 4 | GST popup: "Same as store address" | A GST sale saves the store address | Built, not committed |
| 5 | Sales save a copy of the store's address, phone and email | Change a store's address; an old sale still shows the old one | Built, not committed |

## Settled

| Topic | Decision |
|---|---|
| Required | The address (line 1, city, state, PIN) is required for a new store, including a new tenant's main store, and for saving Edit store. Phone is optional. |
| Phone | One number, optional, any country. |
| Email | Optional; printed on A4 bills. |
| Sale copy | Every sale saves the store's address, phone and email as they were. Bills print from that copy, never from today's store data. |
| GST address | Starts as the store address; a switch allows a different one. |
| Edit store | Opens as a side sheet, like Create store. |
| Errors | Shown under each field when Save is pressed, not while typing. |
