-- Whether an item that is IN the catalogue is currently switched on for sale. Separate from the
-- other two flags on purpose:
--   status         the product's own life in inventory (active / archived)
--   is_sellable    whether it is in the catalogue at all (Remove / Import)
--   catalogue_enabled   on or off for selling, staying listed (greyed) in the catalogue
-- Everything already in the catalogue stays on.
ALTER TABLE public.sellables ADD COLUMN catalogue_enabled boolean NOT NULL DEFAULT true;
