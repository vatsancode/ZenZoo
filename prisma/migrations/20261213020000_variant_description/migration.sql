-- An optional description for each variant, written in Admin only (not sent to the till). A
-- one-variant product or a made-to-order item edits it in its own sheet; a product with several
-- variants edits it per variant. Empty is stored as NULL.

ALTER TABLE public.variants
    ADD COLUMN description character varying(500),
    ADD CONSTRAINT variants_description_not_blank CHECK (description IS NULL OR btrim(description) <> '');
