-- Sales, transfers and other money movements saved at the same moment no longer block each other
-- (docs/pos-crash-test-findings.md, problem 3). No table, balance rule or ledger entry changes.
--
-- 1. adjust_account_balance() locks with FOR NO KEY UPDATE instead of FOR UPDATE. Saving a payment
--    already holds a KEY SHARE lock on the account (its foreign key), which FOR UPDATE must wait
--    for: two payments into one account waited on each other. Balance changes still take turns.
-- 2. Anything that moves money in several accounts locks them all first, in id order, so two of
--    them can't each hold the account the other needs.

CREATE FUNCTION public.lock_payment_accounts(p_account_ids uuid[]) RETURNS void
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM 1
       FROM payment_accounts
      WHERE id = ANY (p_account_ids)
      ORDER BY id
        FOR NO KEY UPDATE;
END;
$$;

-- Unchanged except for the lock.
CREATE OR REPLACE FUNCTION public.adjust_account_balance(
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
       FOR NO KEY UPDATE;

    IF p_kind = 'opening_correction' AND v_locked THEN
        RAISE EXCEPTION 'account % already has money in or out - its opening balance is locked', p_account_id;
    END IF;

    -- Entries are typed by hand and often late, so an account may go below zero once the person
    -- has confirmed it. The API sets this for that one transaction. Money coming in is never refused.
    IF p_delta < 0 AND v_balance + p_delta < 0
       AND current_setting('app.allow_negative_balance', true) IS DISTINCT FROM 'on' THEN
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

-- The three below are unchanged except that they lock their accounts first.
CREATE OR REPLACE FUNCTION public.account_transfers_apply_balances() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM public.lock_payment_accounts(ARRAY[NEW.from_account_id, NEW.to_account_id]);
    PERFORM public.adjust_account_balance(NEW.from_account_id, -NEW.amount, 'transfer_out', NEW.id, NEW.store_id);
    PERFORM public.adjust_account_balance(NEW.to_account_id, NEW.amount, 'transfer_in', NEW.id, NEW.store_id);
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sales_apply_void() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_payment RECORD;
BEGIN
    PERFORM public.lock_payment_accounts(ARRAY(
        SELECT payment_account_id FROM sale_payments
         WHERE sale_id = NEW.id AND payment_account_id IS NOT NULL
    ));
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
    -- Only moving a paid expense from one account to another touches two.
    IF TG_OP = 'UPDATE' AND OLD.status = 'paid' AND NEW.status = 'paid' THEN
        PERFORM public.lock_payment_accounts(ARRAY[OLD.payment_account_id, NEW.payment_account_id]);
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
