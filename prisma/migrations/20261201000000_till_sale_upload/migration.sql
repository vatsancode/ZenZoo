-- Step B: the server accepts sales made on a till (docs/pos-step-b-logic.md). The customer has
-- already paid and left, so such a sale is saved and flagged rather than refused. Sales made in
-- the admin web keep every rule they had: every relaxation below is for source = 'pos' only.

-- 1. What a till sale carries -------------------------------------------------------------------

ALTER TABLE public.sales
    ADD COLUMN pos_device_id          uuid,
    ADD COLUMN received_at            timestamp with time zone,
    -- What is on the customer's paper. sale_number differs only when two sales were printed alike.
    ADD COLUMN printed_receipt_number character varying(50),
    ADD CONSTRAINT sales_pos_device_fk
        FOREIGN KEY (tenant_id, pos_device_id) REFERENCES public.pos_devices(tenant_id, id);

ALTER TABLE public.sale_payments
    -- Cash the customer handed over, when the cashier entered it.
    ADD COLUMN tendered_amount numeric(12,2),
    ADD CONSTRAINT sale_payments_tendered_check CHECK (tendered_amount IS NULL OR tendered_amount >= amount);

-- 2. Things a manager should look at ------------------------------------------------------------

CREATE TABLE public.sale_flags (
    id          uuid DEFAULT uuidv7() NOT NULL,
    tenant_id   uuid NOT NULL,
    store_id    uuid NOT NULL,
    sale_id     uuid NOT NULL,
    kind        character varying(30) NOT NULL,
    details     jsonb DEFAULT '{}'::jsonb NOT NULL,
    created_at  timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at timestamp with time zone,
    CONSTRAINT sale_flags_pkey PRIMARY KEY (id),
    CONSTRAINT sale_flags_sale_kind_unique UNIQUE (tenant_id, sale_id, kind),
    CONSTRAINT sale_flags_kind_check CHECK (kind IN (
        'price_changed', 'stock_short', 'item_unavailable', 'method_off', 'customer_archived',
        'customer_missing', 'cashier_inactive', 'cashier_missing', 'clock_wrong',
        'duplicate_number', 'old_sale', 'quantity_unit')),
    CONSTRAINT sale_flags_sale_fk
        FOREIGN KEY (tenant_id, store_id, sale_id) REFERENCES public.sales(tenant_id, store_id, id)
);
CREATE INDEX idx_sale_flags_open ON public.sale_flags (tenant_id, store_id, created_at)
    WHERE resolved_at IS NULL;

-- A sale that happened but cannot be saved as a sale (an item or payment method that isn't here).
-- Kept whole until someone sorts it out; it moves no stock and no money.
CREATE TABLE public.held_sales (
    tenant_id     uuid NOT NULL,
    -- The id the till gave the sale.
    id            uuid NOT NULL,
    store_id      uuid NOT NULL,
    pos_device_id uuid NOT NULL,
    reason        text NOT NULL,
    payload       jsonb NOT NULL,
    received_at   timestamp with time zone DEFAULT now() NOT NULL,
    resolved_at   timestamp with time zone,
    CONSTRAINT held_sales_pkey PRIMARY KEY (tenant_id, id),
    CONSTRAINT held_sales_store_fk
        FOREIGN KEY (tenant_id, store_id) REFERENCES public.stores(tenant_id, id),
    CONSTRAINT held_sales_device_fk
        FOREIGN KEY (tenant_id, pos_device_id) REFERENCES public.pos_devices(tenant_id, id)
);

-- Units a till sold that the recorded stock didn't have. Stock never goes below zero: this row is
-- what is owed. open = quantity - filled_quantity while closed_at is empty.
CREATE TABLE public.sale_item_shortfalls (
    id              uuid DEFAULT uuidv7() NOT NULL,
    tenant_id       uuid NOT NULL,
    store_id        uuid NOT NULL,
    variant_id      uuid NOT NULL,
    sale_item_id    uuid NOT NULL,
    quantity        numeric(12,3) NOT NULL,
    filled_quantity numeric(12,3) DEFAULT 0 NOT NULL,
    closed_at       timestamp with time zone,
    -- 'filled' by newly recorded stock, 'counted' by a stock count, or the sale was 'voided'.
    closed_reason   character varying(10),
    created_at      timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT sale_item_shortfalls_pkey PRIMARY KEY (id),
    CONSTRAINT sale_item_shortfalls_item_unique UNIQUE (sale_item_id),
    CONSTRAINT sale_item_shortfalls_quantity_check CHECK (quantity > 0),
    CONSTRAINT sale_item_shortfalls_filled_check
        CHECK (filled_quantity >= 0 AND filled_quantity <= quantity),
    CONSTRAINT sale_item_shortfalls_closed_check CHECK (
        (closed_at IS NULL) = (closed_reason IS NULL)
        AND (closed_reason IS NULL OR closed_reason IN ('filled', 'counted', 'voided'))),
    CONSTRAINT sale_item_shortfalls_sale_item_fk
        FOREIGN KEY (tenant_id, store_id, sale_item_id, variant_id)
        REFERENCES public.sale_items(tenant_id, store_id, id, variant_id)
);
CREATE INDEX idx_sale_item_shortfalls_open
    ON public.sale_item_shortfalls (tenant_id, store_id, variant_id) WHERE closed_at IS NULL;

ALTER TABLE public.sale_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.sale_flags
    USING (tenant_id = public.app_current_tenant_id())
    WITH CHECK (tenant_id = public.app_current_tenant_id());
ALTER TABLE public.held_sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.held_sales
    USING (tenant_id = public.app_current_tenant_id())
    WITH CHECK (tenant_id = public.app_current_tenant_id());
ALTER TABLE public.sale_item_shortfalls ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.sale_item_shortfalls
    USING (tenant_id = public.app_current_tenant_id())
    WITH CHECK (tenant_id = public.app_current_tenant_id());

GRANT SELECT, INSERT, UPDATE ON TABLE public.sale_flags TO app_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.held_sales TO app_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.sale_item_shortfalls TO app_role;

-- 3. The rules that change for till sales -------------------------------------------------------

-- A shortfall can only be opened by the till sale being saved.
CREATE FUNCTION public.sale_item_shortfalls_require_pos_draft() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_source character varying;
    v_status character varying;
BEGIN
    SELECT s.source, s.status INTO v_source, v_status
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id AND s.tenant_id = si.tenant_id
     WHERE si.id = NEW.sale_item_id;
    IF v_source IS DISTINCT FROM 'pos' OR v_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'a shortfall can only be recorded while a till sale is being saved';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_sale_item_shortfalls_require_pos_draft
    BEFORE INSERT ON public.sale_item_shortfalls
    FOR EACH ROW EXECUTE FUNCTION public.sale_item_shortfalls_require_pos_draft();

-- A switched-off or archived item can't be sold in the admin web; a till may already have sold it.
CREATE OR REPLACE FUNCTION public.sale_items_require_active_variant() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_variant_status  VARCHAR(20);
    v_sellable_status VARCHAR(20);
BEGIN
    IF EXISTS (SELECT 1 FROM sales s
                WHERE s.id = NEW.sale_id AND s.tenant_id = NEW.tenant_id AND s.source = 'pos') THEN
        RETURN NEW;
    END IF;

    SELECT v.status, s.status INTO v_variant_status, v_sellable_status
      FROM variants v
      JOIN sellables s ON s.id = v.sellable_id AND s.tenant_id = v.tenant_id
     WHERE v.id = NEW.variant_id AND v.tenant_id = NEW.tenant_id;

    IF v_variant_status <> 'active' THEN
        RAISE EXCEPTION 'variant % is % and cannot be sold', NEW.variant_id, v_variant_status;
    END IF;
    IF v_sellable_status <> 'active' THEN
        RAISE EXCEPTION 'variant % belongs to a % sellable and cannot be sold', NEW.variant_id, v_sellable_status;
    END IF;

    RETURN NEW;
END;
$$;

-- Batches may be added to a completed till sale only to fill what it still owes.
CREATE OR REPLACE FUNCTION public.sale_item_batches_require_draft_sale() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_status VARCHAR(20);
    v_source VARCHAR(10);
BEGIN
    SELECT s.status, s.source INTO v_status, v_source
      FROM sale_items si
      JOIN sales s ON s.id = si.sale_id AND s.tenant_id = si.tenant_id
     WHERE si.id = CASE WHEN TG_OP = 'DELETE' THEN OLD.sale_item_id ELSE NEW.sale_item_id END;

    IF v_status <> 'draft' THEN
        IF TG_OP = 'INSERT' AND v_status = 'completed' AND v_source = 'pos'
           AND EXISTS (SELECT 1 FROM sale_item_shortfalls f
                        WHERE f.sale_item_id = NEW.sale_item_id AND f.closed_at IS NULL
                          AND f.quantity - f.filled_quantity >= NEW.quantity) THEN
            RETURN NEW;
        END IF;
        RAISE EXCEPTION 'sale_item_batches cannot be changed once the sale is %', v_status;
    END IF;

    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

-- Batches plus what is still owed can never be more than was sold.
CREATE OR REPLACE FUNCTION public.trg_fn_sale_item_batches_allocation_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_sale_item_id UUID;
    v_quantity     NUMERIC;
    v_allocated    NUMERIC;
    v_owed         NUMERIC;
BEGIN
    v_sale_item_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.sale_item_id ELSE NEW.sale_item_id END;

    SELECT quantity INTO v_quantity FROM sale_items WHERE id = v_sale_item_id;

    SELECT COALESCE(SUM(quantity), 0) INTO v_allocated
      FROM sale_item_batches WHERE sale_item_id = v_sale_item_id;

    SELECT COALESCE(SUM(quantity - filled_quantity), 0) INTO v_owed
      FROM sale_item_shortfalls WHERE sale_item_id = v_sale_item_id AND closed_at IS NULL;

    IF v_allocated + v_owed > v_quantity THEN
        RAISE EXCEPTION 'sale item % batch allocations (%) and shortfall (%) exceed its quantity (%)',
            v_sale_item_id, v_allocated, v_owed, v_quantity;
    END IF;

    RETURN NULL;
END;
$$;

-- A line filled later can draw on one batch more than once, and a batch gets only one reversal per
-- sale line (idx_stock_movements_reversal_unique). So movements are matched to allocations by their
-- totals for each line and batch, not row by row.
CREATE OR REPLACE FUNCTION public.check_sale_item_batch_movements(p_sale_id uuid, p_expected_movement_type character varying) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_missing INTEGER;
BEGIN
    SELECT count(*) INTO v_missing
      FROM (SELECT sib.sale_item_id, sib.batch_id, SUM(sib.quantity) AS quantity
              FROM sale_item_batches sib
              JOIN sale_items si ON si.id = sib.sale_item_id
             WHERE si.sale_id = p_sale_id
             GROUP BY sib.sale_item_id, sib.batch_id) taken
     WHERE taken.quantity <> COALESCE(
               (SELECT SUM(sm.quantity) FROM stock_movements sm
                 WHERE sm.batch_id = taken.batch_id
                   AND sm.movement_type = p_expected_movement_type
                   AND sm.reference_type = 'SALE_ITEM'
                   AND sm.reference_id = taken.sale_item_id), 0);

    IF v_missing > 0 THEN
        RAISE EXCEPTION 'sale % is missing % stock movement(s) of type % for its batch allocations',
            p_sale_id, v_missing, p_expected_movement_type;
    END IF;
END;
$$;

-- Completing a sale: for a till sale, batches plus shortfall make up each stocked line.
CREATE OR REPLACE FUNCTION public.trg_fn_sales_completion_guard() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_unallocated INTEGER;
    v_paid        NUMERIC(14,2);
BEGIN
    IF NEW.status = 'completed' AND OLD.status = 'draft' THEN
        IF NOT EXISTS (SELECT 1 FROM sale_items WHERE sale_id = NEW.id) THEN
            RAISE EXCEPTION 'sale % has no items to complete', NEW.id;
        END IF;

        -- every STOCKED item must be fully accounted for: sum(allocations) + shortfall = quantity.
        -- A made-to-order item (a service) has no batches to draw from, so it is exempt. Only a
        -- till sale can have a shortfall (sale_item_shortfalls_require_pos_draft).
        SELECT count(*) INTO v_unallocated
          FROM sale_items si
          JOIN variants v   ON v.tenant_id = si.tenant_id AND v.id = si.variant_id
          JOIN sellables sl ON sl.tenant_id = v.tenant_id AND sl.store_id = v.store_id AND sl.id = v.sellable_id
         WHERE si.sale_id = NEW.id
           AND sl.kind = 'product'
           AND si.quantity <> COALESCE(
                   (SELECT SUM(sib.quantity) FROM sale_item_batches sib
                     WHERE sib.sale_item_id = si.id), 0)
               + COALESCE(
                   (SELECT SUM(f.quantity - f.filled_quantity) FROM sale_item_shortfalls f
                     WHERE f.sale_item_id = si.id AND f.closed_at IS NULL), 0);

        IF v_unallocated > 0 THEN
            RAISE EXCEPTION 'sale % has % item(s) not fully allocated to batches', NEW.id, v_unallocated;
        END IF;

        PERFORM check_sale_item_batch_movements(NEW.id, 'SOLD');

        -- payments must sum exactly to the sale total: no unexplained underpayment,
        -- customer credit counts because it is itself a sale_payments row
        SELECT COALESCE(SUM(amount), 0) INTO v_paid FROM sale_payments WHERE sale_id = NEW.id;
        IF v_paid <> NEW.total_amount THEN
            RAISE EXCEPTION 'sale % payments (%) do not equal its total (%)',
                NEW.id, v_paid, NEW.total_amount;
        END IF;

        -- every customer-credit payment must have produced a CREDIT_SALE ledger entry
        IF EXISTS (
            SELECT 1 FROM sale_payments sp
              JOIN payment_methods pm ON pm.id = sp.payment_method_id AND pm.tenant_id = sp.tenant_id
             WHERE sp.sale_id = NEW.id AND pm.is_customer_credit
               AND NOT EXISTS (
                   SELECT 1 FROM customer_credit_ledger ccl
                    WHERE ccl.sale_payment_id = sp.id AND ccl.entry_type = 'CREDIT_SALE'
               )
        ) THEN
            RAISE EXCEPTION 'sale % has a customer-credit payment with no matching CREDIT_SALE ledger entry', NEW.id;
        END IF;

    ELSIF NEW.status = 'voided' AND OLD.status = 'completed' THEN
        -- every batch allocation must have a compensating SOLD_REVERSAL movement,
        -- restoring exactly what was sold
        PERFORM check_sale_item_batch_movements(NEW.id, 'SOLD_REVERSAL');

        -- every CREDIT_SALE tied to this sale must have a matching CREDIT_REVERSAL
        IF EXISTS (
            SELECT 1 FROM customer_credit_ledger ccl
             WHERE ccl.sale_id = NEW.id AND ccl.entry_type = 'CREDIT_SALE'
               AND NOT EXISTS (
                   SELECT 1 FROM customer_credit_ledger rev
                    WHERE rev.reverses_entry_id = ccl.id AND rev.entry_type = 'CREDIT_REVERSAL'
               )
        ) THEN
            RAISE EXCEPTION 'sale % has a CREDIT_SALE entry with no matching CREDIT_REVERSAL', NEW.id;
        END IF;
    END IF;

    RETURN NULL;
END;
$$;
