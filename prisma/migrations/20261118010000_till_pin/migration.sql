-- Till PIN: the PIN a person types on a paired till to sign in to sell. For now only the owner's
-- membership gets one (the temporary "till PIN" set from the POS devices page); when the employees
-- module is built, staff PINs live on the employee rows and this column stays for the owner.
-- Only a salted hash is stored - the PIN itself can't be read back, only changed. NULL means no
-- PIN has been set yet.

ALTER TABLE public.tenant_memberships
    ADD COLUMN pin_hash character varying(255),
    ADD COLUMN pin_set_at timestamp with time zone;

-- A PIN and the time it was set always come together.
ALTER TABLE public.tenant_memberships
    ADD CONSTRAINT tenant_memberships_pin_check CHECK ((pin_hash IS NULL) = (pin_set_at IS NULL));

-- No grant change: app_role already has SELECT, INSERT, UPDATE on tenant_memberships.
