-- POS devices: a tablet or till that has been paired to one store. An owner taps "Add device" in
-- Admin, which creates the device straight away in the 'pending' state with a short-lived,
-- one-time pairing code on the row. Entering the code on the tablet flips the device to 'active'
-- and wipes the code; revoking it sets 'revoked'. So a pairing code is just the first stage of a
-- device's life and needs no table of its own.
-- Only SHA-256 hashes are stored (of the code and of the tokens); the raw values are shown once.
-- The routes and the redeem function that use these tables are built separately, not here.

CREATE TABLE public.pos_devices (
    id uuid DEFAULT uuidv7() NOT NULL,
    tenant_id uuid NOT NULL,
    store_id uuid NOT NULL,
    name character varying(100) NOT NULL,
    status character varying(20) DEFAULT 'pending' NOT NULL,
    code_hash character varying(64),
    code_expires_at timestamp with time zone,
    paired_at timestamp with time zone,
    last_seen_at timestamp with time zone,
    revoked_at timestamp with time zone,
    created_by_membership_id uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT pos_devices_pkey PRIMARY KEY (id),
    CONSTRAINT pos_devices_tenant_id_id_unique UNIQUE (tenant_id, id),
    CONSTRAINT pos_devices_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id),
    CONSTRAINT pos_devices_store_fk FOREIGN KEY (tenant_id, store_id) REFERENCES public.stores(tenant_id, id),
    CONSTRAINT pos_devices_created_by_fk FOREIGN KEY (tenant_id, created_by_membership_id) REFERENCES public.tenant_memberships(tenant_id, id),
    CONSTRAINT pos_devices_status_check CHECK (((status)::text = ANY ((ARRAY['pending'::character varying, 'active'::character varying, 'revoked'::character varying])::text[]))),
    -- A pairing code exists exactly while the device is waiting to be paired, and always has an expiry.
    CONSTRAINT pos_devices_code_check CHECK (((status)::text = 'pending') = (code_hash IS NOT NULL) AND (code_hash IS NULL) = (code_expires_at IS NULL)),
    -- paired_at is set once the code was used: required when active, never while still pending.
    CONSTRAINT pos_devices_paired_check CHECK (((status)::text <> 'active' OR paired_at IS NOT NULL) AND ((status)::text <> 'pending' OR paired_at IS NULL)),
    -- revoked_at is set exactly when the device is revoked.
    CONSTRAINT pos_devices_revoked_check CHECK (((status)::text = 'revoked') = (revoked_at IS NOT NULL))
);

-- The tablet only has the code, not yet a tenant, so lookups by code are not tenant-scoped.
CREATE UNIQUE INDEX pos_devices_code_hash_unique ON public.pos_devices USING btree (code_hash) WHERE (code_hash IS NOT NULL);
CREATE INDEX idx_pos_devices_tenant_id ON public.pos_devices USING btree (tenant_id);
CREATE INDEX idx_pos_devices_store_id ON public.pos_devices USING btree (store_id);
CREATE INDEX idx_pos_devices_tenant_status ON public.pos_devices USING btree (tenant_id, status);

ALTER TABLE public.pos_devices ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON public.pos_devices USING ((tenant_id = public.app_current_tenant_id())) WITH CHECK ((tenant_id = public.app_current_tenant_id()));

-- No DELETE: a device is switched off with status = 'revoked', so there is a record of it.
REVOKE ALL ON TABLE public.pos_devices FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON TABLE public.pos_devices TO app_role;

-- The keys a paired device sends with every request: a short-lived access token and a longer-lived
-- refresh token that renews it. A device has several over time, as refresh tokens are swapped for
-- new ones (replaced_at marks the old one, so a stolen, already-used token can be spotted).
CREATE TABLE public.pos_device_tokens (
    id uuid DEFAULT uuidv7() NOT NULL,
    tenant_id uuid NOT NULL,
    device_id uuid NOT NULL,
    -- "access" or "refresh".
    kind character varying(10) NOT NULL,
    token_hash character varying(64) NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    revoked_at timestamp with time zone,
    replaced_at timestamp with time zone,
    CONSTRAINT pos_device_tokens_pkey PRIMARY KEY (id),
    CONSTRAINT pos_device_tokens_token_hash_unique UNIQUE (token_hash),
    CONSTRAINT pos_device_tokens_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id),
    CONSTRAINT pos_device_tokens_device_fk FOREIGN KEY (tenant_id, device_id) REFERENCES public.pos_devices(tenant_id, id),
    CONSTRAINT pos_device_tokens_kind_check CHECK (((kind)::text = ANY ((ARRAY['access'::character varying, 'refresh'::character varying])::text[])))
);

CREATE INDEX idx_pos_device_tokens_tenant_id ON public.pos_device_tokens USING btree (tenant_id);
CREATE INDEX idx_pos_device_tokens_device_id ON public.pos_device_tokens USING btree (device_id);

ALTER TABLE public.pos_device_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON public.pos_device_tokens USING ((tenant_id = public.app_current_tenant_id())) WITH CHECK ((tenant_id = public.app_current_tenant_id()));

-- No DELETE: a token is switched off with revoked_at.
REVOKE ALL ON TABLE public.pos_device_tokens FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON TABLE public.pos_device_tokens TO app_role;
