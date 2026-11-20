-- Payment methods and payment accounts can be "global" (the whole business) or "local" (one store).
--
-- A column says which one it is (scope), so nobody has to guess from an empty store_id. A local row
-- always has a store_id and a global row never does; a CHECK keeps the two in step.
--
--   * payment_methods: scope + store_id + payment_account_id (where the money lands). Switching a
--     global method off switches it off for the whole business; a local method belongs to one store,
--     so switching it off only affects that store. Every method that takes money names its account;
--     only the customer-credit ("store credit") method has none, because no money changes hands.
--   * payment_accounts: scope, and store_id may now be empty (global bank accounts).
--
-- A global method posts into a global account. A local method posts into its own store's account
-- or a global one. The money tables used to require an account from the same store as the
-- transaction; they now require "a global account, or one from the same store" instead.

-- 1. Accounts: scope, and store_id only for local ones --------------------------------------------

ALTER TABLE public.payment_accounts
    ADD COLUMN scope character varying(10) DEFAULT 'local' NOT NULL,
    ALTER COLUMN store_id DROP NOT NULL,
    ADD CONSTRAINT payment_accounts_scope_check CHECK (((scope)::text = ANY ((ARRAY['global'::character varying, 'local'::character varying])::text[]))),
    ADD CONSTRAINT payment_accounts_scope_store_check CHECK (((scope)::text = 'local') = (store_id IS NOT NULL)),
    ADD CONSTRAINT payment_accounts_tenant_id_id_unique UNIQUE (tenant_id, id);

-- Local codes are unique per store (payment_accounts_tenant_store_code_unique); global ones per business.
CREATE UNIQUE INDEX payment_accounts_global_code_unique
    ON public.payment_accounts USING btree (tenant_id, code) WHERE ((scope)::text = 'global');

-- 2. The money tables: "a global account, or one from this store" ------------------------------------

CREATE FUNCTION public.payment_account_store_check() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_row jsonb := to_jsonb(NEW);
    v_store uuid := NULLIF(v_row ->> TG_ARGV[0], '')::uuid;
    v_account_id uuid;
    v_scope character varying;
    v_account_store uuid;
    i integer;
BEGIN
    -- A row with no store (a global account's own opening entry) has nothing to compare.
    IF v_store IS NULL THEN
        RETURN NEW;
    END IF;
    FOR i IN 1 .. TG_NARGS - 1 LOOP
        v_account_id := NULLIF(v_row ->> TG_ARGV[i], '')::uuid;
        CONTINUE WHEN v_account_id IS NULL;
        SELECT a.scope, a.store_id INTO v_scope, v_account_store
          FROM payment_accounts a
         WHERE a.id = v_account_id AND a.tenant_id = (v_row ->> 'tenant_id')::uuid;
        -- Not found: the foreign key reports it.
        CONTINUE WHEN NOT FOUND;
        IF v_scope = 'local' AND v_account_store IS DISTINCT FROM v_store THEN
            RAISE EXCEPTION 'account % belongs to another store', v_account_id;
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$;

ALTER TABLE public.sale_payments DROP CONSTRAINT sale_payments_payment_account_fk;
ALTER TABLE public.sale_payments ADD CONSTRAINT sale_payments_payment_account_fk
    FOREIGN KEY (tenant_id, payment_account_id) REFERENCES public.payment_accounts(tenant_id, id);
CREATE TRIGGER trg_sale_payments_account_store_check BEFORE INSERT OR UPDATE ON public.sale_payments
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'payment_account_id');

ALTER TABLE public.purchase_payments DROP CONSTRAINT purchase_payments_account_fk;
ALTER TABLE public.purchase_payments ADD CONSTRAINT purchase_payments_account_fk
    FOREIGN KEY (tenant_id, payment_account_id) REFERENCES public.payment_accounts(tenant_id, id);
CREATE TRIGGER trg_purchase_payments_account_store_check BEFORE INSERT OR UPDATE ON public.purchase_payments
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'payment_account_id');

ALTER TABLE public.expenses DROP CONSTRAINT expenses_account_fk;
ALTER TABLE public.expenses ADD CONSTRAINT expenses_account_fk
    FOREIGN KEY (tenant_id, payment_account_id) REFERENCES public.payment_accounts(tenant_id, id);
CREATE TRIGGER trg_expenses_account_store_check BEFORE INSERT OR UPDATE ON public.expenses
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'payment_account_id');

ALTER TABLE public.account_transfers DROP CONSTRAINT account_transfers_from_account_fk;
ALTER TABLE public.account_transfers DROP CONSTRAINT account_transfers_to_account_fk;
ALTER TABLE public.account_transfers
    ADD CONSTRAINT account_transfers_from_account_fk
        FOREIGN KEY (tenant_id, from_account_id) REFERENCES public.payment_accounts(tenant_id, id),
    ADD CONSTRAINT account_transfers_to_account_fk
        FOREIGN KEY (tenant_id, to_account_id) REFERENCES public.payment_accounts(tenant_id, id);
CREATE TRIGGER trg_account_transfers_account_store_check BEFORE INSERT ON public.account_transfers
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'from_account_id', 'to_account_id');

ALTER TABLE public.customer_credit_ledger DROP CONSTRAINT customer_credit_ledger_account_fk;
ALTER TABLE public.customer_credit_ledger ADD CONSTRAINT customer_credit_ledger_account_fk
    FOREIGN KEY (tenant_id, payment_account_id) REFERENCES public.payment_accounts(tenant_id, id);
CREATE TRIGGER trg_customer_credit_ledger_account_store_check BEFORE INSERT ON public.customer_credit_ledger
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'payment_account_id');

ALTER TABLE public.sale_returns DROP CONSTRAINT sale_returns_refund_account_fk;
ALTER TABLE public.sale_returns ADD CONSTRAINT sale_returns_refund_account_fk
    FOREIGN KEY (tenant_id, refund_account_id) REFERENCES public.payment_accounts(tenant_id, id);
CREATE TRIGGER trg_sale_returns_account_store_check BEFORE INSERT ON public.sale_returns
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'refund_account_id');

-- The ledger records which store caused a movement when it knows. A movement on a global account
-- that no store caused (an opening balance, a correction) has none.
ALTER TABLE public.account_ledger DROP CONSTRAINT account_ledger_account_fk;
ALTER TABLE public.account_ledger ALTER COLUMN store_id DROP NOT NULL;
ALTER TABLE public.account_ledger ADD CONSTRAINT account_ledger_account_fk
    FOREIGN KEY (tenant_id, account_id) REFERENCES public.payment_accounts(tenant_id, id);
CREATE TRIGGER trg_account_ledger_account_store_check BEFORE INSERT ON public.account_ledger
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'account_id');

-- 3. Methods: scope, store, and the account the money lands in -----------------------------------

ALTER TABLE public.payment_methods
    ADD COLUMN scope character varying(10) DEFAULT 'global' NOT NULL,
    ADD COLUMN store_id uuid,
    ADD COLUMN payment_account_id uuid,
    ADD CONSTRAINT payment_methods_scope_check CHECK (((scope)::text = ANY ((ARRAY['global'::character varying, 'local'::character varying])::text[]))),
    ADD CONSTRAINT payment_methods_scope_store_check CHECK (((scope)::text = 'local') = (store_id IS NOT NULL)),
    ADD CONSTRAINT payment_methods_store_fk FOREIGN KEY (tenant_id, store_id) REFERENCES public.stores(tenant_id, id),
    ADD CONSTRAINT payment_methods_account_fk FOREIGN KEY (tenant_id, payment_account_id) REFERENCES public.payment_accounts(tenant_id, id);

-- The old "one code per business" rule goes first: each store gets its own Cash below.
ALTER TABLE public.payment_methods DROP CONSTRAINT payment_methods_tenant_code_unique;

-- Backfill, before the "every method names an account" rule is added:
-- 3a. Every business that has methods gets one global "Main account" to link its existing methods to.
INSERT INTO public.payment_accounts (tenant_id, store_id, scope, name, code)
SELECT DISTINCT m.tenant_id, NULL::uuid, 'global', 'Main account', 'main'
  FROM public.payment_methods m
 WHERE NOT m.is_customer_credit;

UPDATE public.payment_methods m
   SET payment_account_id = a.id
  FROM public.payment_accounts a
 WHERE a.tenant_id = m.tenant_id AND a.scope = 'global' AND a.code = 'main'
   AND NOT m.is_customer_credit;

-- 3b. Cash is a till drawer, so it is a local method per store, linked to that store's cash drawer.
INSERT INTO public.payment_methods (tenant_id, name, code, scope, store_id, payment_account_id, sort_order)
SELECT s.tenant_id, 'Cash', 'CASH', 'local', s.id, drawer.id, legacy.sort_order
  FROM public.stores s
  JOIN public.payment_methods legacy
    ON legacy.tenant_id = s.tenant_id AND legacy.code = 'CASH' AND legacy.scope = 'global'
  JOIN LATERAL (
        SELECT a.id
          FROM public.payment_accounts a
         WHERE a.tenant_id = s.tenant_id AND a.store_id = s.id AND a.scope = 'local' AND a.status = 'active'
         ORDER BY (a.code = 'cash-drawer') DESC, a.created_at
         LIMIT 1
       ) drawer ON true;

-- The old business-wide Cash stays (past sales point at it) but is switched off.
UPDATE public.payment_methods g
   SET status = 'disabled'
 WHERE g.code = 'CASH' AND g.scope = 'global'
   AND EXISTS (SELECT 1 FROM public.payment_methods l
                WHERE l.tenant_id = g.tenant_id AND l.code = 'CASH' AND l.scope = 'local');

-- 3c. The rules.
ALTER TABLE public.payment_methods
    ADD CONSTRAINT payment_methods_account_required_check
        CHECK (is_customer_credit OR payment_account_id IS NOT NULL),
    ADD CONSTRAINT payment_methods_credit_global_check
        CHECK (NOT is_customer_credit OR (payment_account_id IS NULL AND (scope)::text = 'global'));

-- Codes: unique across the business's global methods, and unique within one store's local methods.
CREATE UNIQUE INDEX payment_methods_global_code_unique
    ON public.payment_methods USING btree (tenant_id, code) WHERE ((scope)::text = 'global');
CREATE UNIQUE INDEX payment_methods_local_code_unique
    ON public.payment_methods USING btree (tenant_id, store_id, code) WHERE ((scope)::text = 'local');
CREATE INDEX idx_payment_methods_store ON public.payment_methods USING btree (tenant_id, store_id) WHERE store_id IS NOT NULL;

-- A global method lands in a global account; a local method in its own store's account or a global one.
CREATE FUNCTION public.payment_methods_check_account() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_scope character varying;
    v_store uuid;
BEGIN
    IF NEW.payment_account_id IS NULL THEN
        RETURN NEW;
    END IF;
    SELECT a.scope, a.store_id INTO v_scope, v_store
      FROM payment_accounts a
     WHERE a.id = NEW.payment_account_id AND a.tenant_id = NEW.tenant_id;
    IF NOT FOUND THEN
        RETURN NEW;
    END IF;
    IF NEW.scope = 'global' AND v_scope <> 'global' THEN
        RAISE EXCEPTION 'a business-wide payment method needs a business-wide account';
    END IF;
    IF NEW.scope = 'local' AND v_scope = 'local' AND v_store IS DISTINCT FROM NEW.store_id THEN
        RAISE EXCEPTION 'a store payment method needs one of its own accounts or a business-wide one';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_payment_methods_check_account
    BEFORE INSERT OR UPDATE OF payment_account_id, scope, store_id ON public.payment_methods
    FOR EACH ROW EXECUTE FUNCTION public.payment_methods_check_account();

-- 4. New shops start with the same setup the backfill above gives existing ones: a business-wide
--    Main account for the business-wide methods, and a Cash method per store on its cash drawer.
CREATE OR REPLACE FUNCTION public.provision_new_account(p_email character varying, p_password_hash character varying, p_first_name character varying, p_last_name character varying, p_tenant_name character varying, p_tenant_slug character varying, p_store_name character varying, p_store_code character varying) RETURNS TABLE(user_id uuid, tenant_id uuid, store_id uuid, membership_id uuid)
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
DECLARE
    v_user_id       UUID;
    v_tenant_id     UUID;
    v_store_id      UUID;
    v_owner_role_id UUID;
    v_membership_id UUID;
    v_main_account_id UUID;
    v_drawer_id     UUID;
BEGIN
    INSERT INTO users (email, password_hash, first_name, last_name)
    VALUES (lower(p_email), p_password_hash, p_first_name, p_last_name)
    RETURNING id INTO v_user_id;

    INSERT INTO tenants (name, slug, status, owner_user_id)
    VALUES (p_tenant_name, p_tenant_slug, 'trial', v_user_id)
    RETURNING id INTO v_tenant_id;

    -- One business-wide account for the business-wide methods to land in. Cash is added below, per
    -- store, because each store has its own till drawer.
    INSERT INTO payment_accounts (tenant_id, store_id, scope, name, code)
    VALUES (v_tenant_id, NULL, 'global', 'Main account', 'main')
    RETURNING id INTO v_main_account_id;

    INSERT INTO payment_methods (tenant_id, name, code, scope, payment_account_id)
    VALUES
        (v_tenant_id, 'UPI', 'UPI', 'global', v_main_account_id),
        (v_tenant_id, 'Card', 'CARD', 'global', v_main_account_id),
        (v_tenant_id, 'Bank transfer', 'BANK_TRANSFER', 'global', v_main_account_id);

    INSERT INTO units (tenant_id, code, name, allow_decimals)
    VALUES
        (v_tenant_id, 'pcs', 'Pieces', false),
        (v_tenant_id, 'kg', 'Kilograms', true),
        (v_tenant_id, 'g', 'Grams', true),
        (v_tenant_id, 'L', 'Litres', true),
        (v_tenant_id, 'ml', 'Millilitres', true);

    INSERT INTO expense_categories (tenant_id, name, is_catch_all)
    VALUES
        (v_tenant_id, 'Rent', false),
        (v_tenant_id, 'Salaries', false),
        (v_tenant_id, 'Electricity', false),
        (v_tenant_id, 'Transport', false),
        (v_tenant_id, 'Packaging', false),
        (v_tenant_id, 'Marketing', false),
        (v_tenant_id, 'Repairs', false),
        (v_tenant_id, 'Tea and snacks', false),
        (v_tenant_id, 'Other', true);

    INSERT INTO stores (tenant_id, name, code)
    VALUES (v_tenant_id, p_store_name, p_store_code)
    RETURNING id INTO v_store_id;

    INSERT INTO categories (tenant_id, store_id, name)
    VALUES (v_tenant_id, v_store_id, 'Others');

    INSERT INTO payment_accounts (tenant_id, store_id, scope, name, code)
    VALUES (v_tenant_id, v_store_id, 'local', 'Cash drawer', 'cash-drawer')
    RETURNING id INTO v_drawer_id;

    INSERT INTO payment_methods (tenant_id, name, code, scope, store_id, payment_account_id)
    VALUES (v_tenant_id, 'Cash', 'CASH', 'local', v_store_id, v_drawer_id);

    INSERT INTO roles (tenant_id, name, description, is_owner_role)
    VALUES (v_tenant_id, 'Owner', 'Everything, including users and settings.', true)
    RETURNING id INTO v_owner_role_id;

    INSERT INTO role_permissions (role_id, tenant_id, area, access_level)
    SELECT v_owner_role_id, v_tenant_id, area, 'delete'
    FROM unnest(ARRAY[
        'dashboard', 'stocks', 'catalogue', 'vendors', 'purchases',
        'expenses', 'pos', 'sales', 'customers', 'settings', 'users', 'accounts'
    ]) AS area;

    INSERT INTO tenant_memberships (tenant_id, user_id, role_id, status)
    VALUES (v_tenant_id, v_user_id, v_owner_role_id, 'active')
    RETURNING id INTO v_membership_id;

    RETURN QUERY SELECT v_user_id, v_tenant_id, v_store_id, v_membership_id;
END;
$$;

-- 5. The ledger remembers which store caused a movement, even on a global account ----------------
-- A global account has no store of its own, so every function that moves money now passes the store
-- the movement came from (the sale's, the expense's ...) and the ledger row records it. That keeps
-- a store's ledger complete: it shows its own accounts' movements and what it put into a global
-- account. A movement nobody's store caused (an opening correction) still has none.

DROP FUNCTION public.adjust_account_balance(uuid, numeric, character varying, uuid);

CREATE FUNCTION public.adjust_account_balance(
    p_account_id uuid,
    p_delta numeric,
    p_kind character varying,
    p_source_id uuid,
    p_store_id uuid DEFAULT NULL
) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_balance   numeric(14,2);
    v_tenant_id uuid;
    v_store_id  uuid;
    v_locked    boolean;
BEGIN
    SELECT balance, tenant_id, store_id, opening_locked
      INTO v_balance, v_tenant_id, v_store_id, v_locked
      FROM payment_accounts
     WHERE id = p_account_id
       FOR UPDATE;

    IF p_kind = 'opening_correction' AND v_locked THEN
        RAISE EXCEPTION 'account % already has money in or out - its opening balance is locked', p_account_id;
    END IF;

    IF v_balance + p_delta < 0 THEN
        RAISE EXCEPTION 'account % has a balance of % - not enough balance for a change of %',
            p_account_id, v_balance, p_delta;
    END IF;

    UPDATE payment_accounts
       SET balance = balance + p_delta,
           opening_locked = opening_locked
               OR p_kind NOT IN ('starting_balance', 'opening_balance', 'opening_correction')
     WHERE id = p_account_id;

    IF p_delta <> 0 THEN
        INSERT INTO account_ledger (tenant_id, store_id, account_id, kind, source_id, amount, balance_after)
        VALUES (v_tenant_id, COALESCE(p_store_id, v_store_id), p_account_id, p_kind, p_source_id, p_delta, v_balance + p_delta);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.account_transfers_apply_balances() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM public.adjust_account_balance(NEW.from_account_id, -NEW.amount, 'transfer_out', NEW.id, NEW.store_id);
    PERFORM public.adjust_account_balance(NEW.to_account_id, NEW.amount, 'transfer_in', NEW.id, NEW.store_id);
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.purchase_payments_before_insert() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_status character varying(20);
BEGIN
    SELECT status INTO v_status FROM purchases WHERE id = NEW.purchase_id;
    IF v_status NOT IN ('ordered', 'received') THEN
        RAISE EXCEPTION 'a payment can only be recorded against an ordered or received purchase, not %', v_status;
    END IF;

    PERFORM public.adjust_account_balance(NEW.payment_account_id, -NEW.amount, 'purchase_payment', NEW.id, NEW.store_id);

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sale_payments_apply_balance() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF NEW.payment_account_id IS NOT NULL THEN
        PERFORM public.adjust_account_balance(NEW.payment_account_id, NEW.amount, 'sale_payment', NEW.id, NEW.store_id);
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.customer_credit_ledger_apply_receipt() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_is_credit BOOLEAN;
BEGIN
    IF NEW.entry_type = 'CREDIT_PAYMENT' THEN
        SELECT is_customer_credit INTO v_is_credit
          FROM payment_methods
         WHERE id = NEW.payment_method_id AND tenant_id = NEW.tenant_id;
        IF v_is_credit THEN
            RAISE EXCEPTION 'customer_credit_ledger % was received by a customer-credit method, which is not money', NEW.id;
        END IF;
        -- amount is negative for a payment; the account gains its size.
        PERFORM public.adjust_account_balance(NEW.payment_account_id, -NEW.amount, 'customer_payment', NEW.id, NEW.store_id);
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sale_returns_apply_refund() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_is_credit BOOLEAN;
BEGIN
    IF NEW.refund_mode = 'money' THEN
        SELECT is_customer_credit INTO v_is_credit
          FROM payment_methods WHERE id = NEW.refund_method_id AND tenant_id = NEW.tenant_id;
        IF v_is_credit THEN
            RAISE EXCEPTION 'sale_return % refunds by a customer-credit method, which is not money', NEW.id;
        END IF;
        PERFORM public.adjust_account_balance(NEW.refund_account_id, -NEW.refund_amount, 'sale_refund', NEW.id, NEW.store_id);
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sales_apply_void() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_payment RECORD;
BEGIN
    FOR v_payment IN
        SELECT payment_account_id, amount
          FROM sale_payments
         WHERE sale_id = NEW.id AND payment_account_id IS NOT NULL
         ORDER BY id
    LOOP
        PERFORM public.adjust_account_balance(v_payment.payment_account_id, -v_payment.amount, 'sale_void', NEW.id, NEW.store_id);
    END LOOP;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.expenses_apply_balance() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    IF TG_OP = 'UPDATE'
       AND OLD.status = 'paid' AND NEW.status = 'paid'
       AND OLD.payment_account_id = NEW.payment_account_id
       AND OLD.total = NEW.total THEN
        RETURN NULL;
    END IF;
    IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.status = 'paid' THEN
        PERFORM public.adjust_account_balance(OLD.payment_account_id, OLD.total, 'expense_reversal', OLD.id, OLD.store_id);
    END IF;
    IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.status = 'paid' THEN
        PERFORM public.adjust_account_balance(NEW.payment_account_id, -NEW.total, 'expense_payment', NEW.id, NEW.store_id);
    END IF;
    RETURN NULL;
END;
$$;
