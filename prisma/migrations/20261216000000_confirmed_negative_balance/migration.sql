-- Lets a confirmed payment take an account below zero. Without the confirmation it is still refused.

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
       FOR UPDATE;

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
