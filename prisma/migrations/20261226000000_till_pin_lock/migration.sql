-- Wrong till PINs are counted on the till's own row (docs/pos-step-f-logic.md). They used to be
-- counted in the API server's memory, so a restart cleared a lock, and several tries sent at once
-- could all be checked before any of them was counted.
--
-- No grant change: app_role already has SELECT, INSERT, UPDATE on pos_devices.

ALTER TABLE public.pos_devices
    ADD COLUMN pin_wrong_tries integer DEFAULT 0 NOT NULL,
    ADD COLUMN pin_locked_until timestamp with time zone,
    ADD CONSTRAINT pos_devices_pin_wrong_tries_check CHECK (pin_wrong_tries >= 0);
