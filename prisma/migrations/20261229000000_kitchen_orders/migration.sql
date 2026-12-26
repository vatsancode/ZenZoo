-- Kitchen orders (docs/kitchen-orders.md): a till sends the items of an open bill to the kitchen
-- screen, the kitchen ticks them off, the till marks them served. Nothing here touches money or stock.

-- 1. Which stores use it, and which tablets are kitchen screens ---------------------------------

ALTER TABLE public.stores
    ADD COLUMN kitchen_enabled boolean DEFAULT false NOT NULL;

ALTER TABLE public.pos_devices
    ADD COLUMN device_type character varying(10) DEFAULT 'till' NOT NULL,
    ADD CONSTRAINT pos_devices_device_type_check CHECK (device_type IN ('till', 'kitchen'));

-- 2. The orders --------------------------------------------------------------------------------

-- There is no status column: it is worked out from the times below, so it can't disagree with them.
CREATE TABLE public.kitchen_orders (
    tenant_id     uuid NOT NULL,
    -- Made by the till, so an order sent twice is saved once.
    id            uuid NOT NULL,
    store_id      uuid NOT NULL,
    pos_device_id uuid NOT NULL,
    -- The till's own open bill. It becomes a sale only when paid, so there is nothing to refer to.
    bill_id       uuid NOT NULL,
    bill_name     character varying(100) NOT NULL,
    -- 1 for the first order of a bill, 2 for the next one sent from it.
    order_number  integer NOT NULL,
    -- When the cashier sent it, by this server's clock.
    sent_at       timestamp with time zone NOT NULL,
    served_at     timestamp with time zone,
    paid_at       timestamp with time zone,
    created_at    timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT kitchen_orders_pkey PRIMARY KEY (tenant_id, id),
    CONSTRAINT kitchen_orders_number_check CHECK (order_number > 0),
    CONSTRAINT kitchen_orders_store_fk
        FOREIGN KEY (tenant_id, store_id) REFERENCES public.stores(tenant_id, id),
    CONSTRAINT kitchen_orders_device_fk
        FOREIGN KEY (tenant_id, pos_device_id) REFERENCES public.pos_devices(tenant_id, id)
);
CREATE INDEX idx_kitchen_orders_open ON public.kitchen_orders (tenant_id, store_id, created_at)
    WHERE served_at IS NULL;
CREATE INDEX idx_kitchen_orders_bill ON public.kitchen_orders (tenant_id, pos_device_id, bill_id);

CREATE TABLE public.kitchen_order_items (
    tenant_id    uuid NOT NULL,
    order_id     uuid NOT NULL,
    -- The till's id for the line. The same line can be sent again in a later order.
    id           uuid NOT NULL,
    line_number  integer NOT NULL,
    variant_id   uuid,
    -- What a kitchen screen filters by, so two kitchens can each show their own dishes.
    category_id   uuid,
    category_name character varying(100),
    -- As it was on the bill: a later change to the catalogue doesn't change an order.
    name         character varying(300) NOT NULL,
    quantity     numeric(12,3) NOT NULL,
    note         character varying(500) DEFAULT '' NOT NULL,
    started_at   timestamp with time zone,
    done_at      timestamp with time zone,
    cancelled_at timestamp with time zone,
    CONSTRAINT kitchen_order_items_pkey PRIMARY KEY (tenant_id, order_id, id),
    CONSTRAINT kitchen_order_items_quantity_check CHECK (quantity > 0),
    CONSTRAINT kitchen_order_items_order_fk
        FOREIGN KEY (tenant_id, order_id) REFERENCES public.kitchen_orders(tenant_id, id)
);

ALTER TABLE public.kitchen_orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.kitchen_orders
    USING (tenant_id = public.app_current_tenant_id())
    WITH CHECK (tenant_id = public.app_current_tenant_id());
ALTER TABLE public.kitchen_order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.kitchen_order_items
    USING (tenant_id = public.app_current_tenant_id())
    WITH CHECK (tenant_id = public.app_current_tenant_id());

GRANT SELECT, INSERT, UPDATE ON TABLE public.kitchen_orders TO app_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.kitchen_order_items TO app_role;

-- 3. The device check also says what kind of tablet it is ----------------------------------------
-- Otherwise unchanged from 20261119000000_pos_device_auth. Dropped first because a function's
-- result columns can't be changed in place.

DROP FUNCTION public.find_pos_device(character varying);
CREATE FUNCTION public.find_pos_device(p_token_hash character varying)
RETURNS TABLE(device_id uuid, tenant_id uuid, store_id uuid, token_id uuid, device_type character varying)
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
#variable_conflict use_column
BEGIN
    RETURN QUERY
    WITH hit AS (
        SELECT d.id AS hit_device, d.tenant_id AS hit_tenant, d.store_id AS hit_store,
               t.id AS hit_token, d.device_type AS hit_type
          FROM pos_device_tokens t
          JOIN pos_devices d ON d.tenant_id = t.tenant_id AND d.id = t.device_id
          JOIN stores s ON s.tenant_id = d.tenant_id AND s.id = d.store_id
         WHERE t.token_hash = p_token_hash
           AND t.kind = 'access'
           AND t.revoked_at IS NULL
           AND t.expires_at > now()
           AND d.status = 'active'
           AND s.status = 'active'
    ), used AS (
        UPDATE pos_device_tokens ut
           SET first_used_at = now()
          FROM hit
         WHERE ut.id = hit.hit_token
           AND ut.first_used_at IS NULL
        RETURNING ut.id
    ), seen AS (
        UPDATE pos_devices u
           SET last_seen_at = now()
          FROM hit
         WHERE u.tenant_id = hit.hit_tenant
           AND u.id = hit.hit_device
           AND (u.last_seen_at IS NULL OR u.last_seen_at < now() - interval '5 minutes')
        RETURNING u.id
    )
    SELECT hit.hit_device, hit.hit_tenant, hit.hit_store, hit.hit_token, hit.hit_type FROM hit;
END;
$$;

REVOKE ALL ON FUNCTION public.find_pos_device(character varying) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_pos_device(character varying) TO app_role;
