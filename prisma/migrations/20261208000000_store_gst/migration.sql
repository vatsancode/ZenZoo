-- GST details of a store (docs/gst-plan.md). Off for every store to start. The details are kept
-- when GST is switched off. The GSTIN's format is checked by the server (@zenzoo/pricing).

ALTER TABLE public.stores
    ADD COLUMN gst_enabled       boolean DEFAULT false NOT NULL,
    ADD COLUMN gstin             character varying(15),
    ADD COLUMN gst_business_name character varying(200),
    ADD COLUMN gst_address       character varying(300),
    ADD CONSTRAINT stores_gst_details_check
        CHECK (NOT gst_enabled
               OR (gstin IS NOT NULL AND gst_business_name IS NOT NULL AND gst_address IS NOT NULL));
