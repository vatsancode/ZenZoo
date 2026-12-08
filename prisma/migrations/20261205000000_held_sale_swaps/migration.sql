-- A held sale's missing item or payment method can be swapped for one of the store's own before it
-- is tried again (docs/needs-attention-actions.md, B1-B3). The till's copy (payload) is never
-- changed; what was swapped for what is kept here, with who (resolved_by) and when (resolved_at).

ALTER TABLE public.held_sales
    ADD COLUMN resolution_details jsonb;
