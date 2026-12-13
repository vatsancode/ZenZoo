# Observations while building the kit (13 Dec 2026)

Found while setting up, before Step 3. Not yet tested or bucketed; each is checked in its module and then reported as Bug, Not an issue, or a question for you.

| # | What I saw | Why it matters | Where it gets checked |
|---|---|---|---|
| O1 | There is no screen or API to limit a user to certain stores. The rule exists in the database (`membership_store_access`) and the server checks it, but it is only ever written when someone already limited creates a store. | With several stores per business in production, every user (including a cashier) can open every store. | F10 / F11 |
| O2 | A new business gets only an **Owner** role. There is no Manager role until the owner creates one. | You said the product ships with owner and manager. | F1 / F10: please confirm whether Manager should exist by default |
| O3 | Bank transfer, Card and UPI all land in one shared "Main account" for every store; only Cash has a per-store drawer. | Per-store money reports for card/UPI depend on this. | F3 / F11 |
| O4 | A product can be sold only after it is added to the store's **Catalogue** (or auto-import is on). | Missing from the flow map; added to F1. A product added in Stocks but not in the Catalogue can't be billed. | F1 |
| O5 | Batch barcodes are printed on labels but scanning one at the point of sale finds nothing (scan matches the variant SKU only). | Found earlier in this session. | F3 |
