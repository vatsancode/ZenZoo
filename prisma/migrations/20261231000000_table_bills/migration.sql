-- Table orders (docs/table-orders.md): tablets that take orders at the tables and send their bills to
-- the counter till, which charges them. A bill here is not a sale: the counter's sale is.

ALTER TABLE public.pos_devices
    DROP CONSTRAINT pos_devices_device_type_check,
    ADD CONSTRAINT pos_devices_device_type_check CHECK (device_type IN ('till', 'kitchen', 'table'));

CREATE TABLE public.table_bills (
    tenant_id         uuid NOT NULL,
    -- The table tablet's id for the bill: the same as kitchen_orders.bill_id.
    id                uuid NOT NULL,
    store_id          uuid NOT NULL,
    table_device_id   uuid NOT NULL,
    -- The till that has it open, or that paid or voided it.
    counter_device_id uuid,
    -- Goes up each time the table sends it, so a late message about an earlier one is recognised.
    version           integer NOT NULL,
    name              character varying(100) DEFAULT '' NOT NULL,
    lines             jsonb DEFAULT '[]' NOT NULL,
    status            character varying(10) NOT NULL,
    void_reason       character varying(200),
    sent_at           timestamp with time zone DEFAULT now() NOT NULL,
    closed_at         timestamp with time zone,
    created_at        timestamp with time zone DEFAULT now() NOT NULL,
    updated_at        timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT table_bills_pkey PRIMARY KEY (tenant_id, id),
    CONSTRAINT table_bills_version_check CHECK (version > 0),
    CONSTRAINT table_bills_status_check
        CHECK (status IN ('waiting', 'open', 'returned', 'taken', 'paid', 'voided')),
    -- Open, paid and voided bills have a till; one that waits or is back at the table has none.
    CONSTRAINT table_bills_counter_check
        CHECK ((counter_device_id IS NOT NULL) = (status IN ('open', 'paid', 'voided'))),
    CONSTRAINT table_bills_closed_check
        CHECK ((closed_at IS NOT NULL) = (status IN ('paid', 'voided'))),
    CONSTRAINT table_bills_store_fk
        FOREIGN KEY (tenant_id, store_id) REFERENCES public.stores(tenant_id, id),
    CONSTRAINT table_bills_table_fk
        FOREIGN KEY (tenant_id, table_device_id) REFERENCES public.pos_devices(tenant_id, id),
    CONSTRAINT table_bills_counter_fk
        FOREIGN KEY (tenant_id, counter_device_id) REFERENCES public.pos_devices(tenant_id, id)
);
CREATE INDEX idx_table_bills_store ON public.table_bills (tenant_id, store_id, closed_at);

ALTER TABLE public.table_bills ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.table_bills
    USING (tenant_id = public.app_current_tenant_id())
    WITH CHECK (tenant_id = public.app_current_tenant_id());
GRANT SELECT, INSERT, UPDATE ON TABLE public.table_bills TO app_role;
