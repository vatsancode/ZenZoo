-- A store's address, phone and email (docs/store-address-plan.md). Stores made before this have
-- none, so every column may be empty; the server asks for the address when a store is made or
-- edited. The state is its GST code ("33" is Tamil Nadu); the words come from @zenzoo/pricing.
-- "GST address same as store address" is off for stores that already typed a GST address, and on
-- for stores made from now.

ALTER TABLE public.stores
    ADD COLUMN address_line1     character varying(100),
    ADD COLUMN address_line2     character varying(100),
    ADD COLUMN city              character varying(60),
    ADD COLUMN state_code        character(2),
    ADD COLUMN pin_code          character(6),
    ADD COLUMN phone             character varying(20),
    ADD COLUMN email             character varying(200),
    ADD COLUMN gst_address_same  boolean DEFAULT false NOT NULL;

ALTER TABLE public.stores ALTER COLUMN gst_address_same SET DEFAULT true;

ALTER TABLE public.stores
    ADD CONSTRAINT stores_address_check
        CHECK (address_line1 IS NULL
               OR (city IS NOT NULL AND state_code IS NOT NULL AND pin_code IS NOT NULL)),
    ADD CONSTRAINT stores_pin_code_check
        CHECK (pin_code IS NULL OR pin_code ~ '^[1-9][0-9]{5}$'),
    ADD CONSTRAINT stores_state_code_check
        CHECK (state_code IS NULL OR state_code ~ '^[0-9]{2}$');
