-- A sale keeps the address, phone and email its bill prints, as they were when it was made, so a
-- reprint never changes (docs/store-address-plan.md, docs/admin-bill-printing-plan.md).
--
-- One address for every bill: on a GST sale it is the GST address (the store's own address while
-- "same as store address" is on, otherwise the typed registered one); on any other sale it is the
-- store's address. gst_address already held the first, so it is renamed and old GST sales keep
-- theirs. Older sales without GST have none, and print without one.

ALTER TABLE public.sales RENAME COLUMN gst_address TO address;

ALTER TABLE public.sales
    ADD COLUMN phone character varying(20),
    ADD COLUMN email character varying(200);
