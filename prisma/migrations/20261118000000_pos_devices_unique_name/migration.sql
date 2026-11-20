-- Two live devices in one store can't share a name (ignoring capitals). Revoked devices are left
-- out, so a switched-off device's name can be used again. The capabilities check this first for a
-- friendly message; this index is what stops two people adding the same name at the same moment.
-- If this fails, two live devices in a store already share a name: rename or revoke one first.
CREATE UNIQUE INDEX pos_devices_store_name_unique
    ON public.pos_devices USING btree (store_id, lower((name)::text))
    WHERE ((status)::text <> 'revoked');
