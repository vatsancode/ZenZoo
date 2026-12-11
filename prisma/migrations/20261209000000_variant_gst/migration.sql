-- GST on items (docs/gst-plan.md). Every variant starts at 0%, added on top, so no price changes.
-- The HSN code belongs to the product and is shared by its variants.

ALTER TABLE public.variants
    ADD COLUMN gst_rate     numeric(5,2) DEFAULT 0 NOT NULL,
    ADD COLUMN gst_included boolean DEFAULT false NOT NULL,
    ADD CONSTRAINT variants_gst_rate_check CHECK (gst_rate >= 0 AND gst_rate <= 100);

ALTER TABLE public.sellables
    ADD COLUMN hsn_code character varying(8);
