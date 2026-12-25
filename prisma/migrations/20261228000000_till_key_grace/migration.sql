-- A delayed request no longer switches a till off (docs/pos-crash-test-findings.md, problem 16).
--
-- The till asks for new tokens, the request is held up on the network and the app is closed. It
-- opens again, asks again and gets new tokens. When the first request then arrives, it carries a
-- refresh token whose replacement is already in use, which looks exactly like a stolen copy.
--
-- For 60 seconds after a swap such a request is now refused with outcome 'late': no new tokens, and
-- nothing cancelled. A copy used after that still switches the till off, as before.
--
-- The function is otherwise unchanged from 20261119000000_pos_device_auth.

CREATE OR REPLACE FUNCTION public.rotate_pos_refresh_token(
    p_old_hash character varying,
    p_access_hash character varying,
    p_access_expires_at timestamp with time zone,
    p_refresh_hash character varying,
    p_refresh_expires_at timestamp with time zone
) RETURNS TABLE(device_id uuid, tenant_id uuid, store_id uuid, outcome text)
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
#variable_conflict use_column
DECLARE
    v_token pos_device_tokens%ROWTYPE;
    v_device pos_devices%ROWTYPE;
    v_pair uuid := uuidv7();
    v_pair_used boolean;
    v_pair_made timestamp with time zone;
BEGIN
    -- Locked, so two requests with the same refresh token are handled one after the other.
    SELECT t.* INTO v_token
      FROM pos_device_tokens t
     WHERE t.token_hash = p_old_hash AND t.kind = 'refresh'
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT d.* INTO v_device
      FROM pos_devices d
     WHERE d.tenant_id = v_token.tenant_id AND d.id = v_token.device_id;
    IF v_device.status <> 'active' THEN
        RETURN;
    END IF;
    IF v_token.revoked_at IS NOT NULL OR v_token.expires_at <= now() THEN
        RETURN;
    END IF;

    IF v_token.replaced_at IS NOT NULL THEN
        -- Swapped before. Was the pair it was swapped for ever used by the till?
        SELECT COALESCE(bool_or(t.first_used_at IS NOT NULL OR t.replaced_at IS NOT NULL), false),
               max(t.created_at)
          INTO v_pair_used, v_pair_made
          FROM pos_device_tokens t
         WHERE t.tenant_id = v_token.tenant_id
           AND t.device_id = v_token.device_id
           AND t.pair_id = v_token.replaced_by_pair_id;

        -- Used, but the swap was only just made: most likely the till's own earlier request, held up
        -- on the way. It gets nothing, and nothing is switched off for it.
        IF v_pair_used AND v_pair_made > now() - interval '60 seconds' THEN
            RETURN QUERY SELECT v_device.id, v_device.tenant_id, v_device.store_id, 'late'::text;
            RETURN;
        END IF;

        -- No recorded replacement pair is treated like a used one: when in doubt, don't trust it.
        IF v_token.replaced_by_pair_id IS NULL OR v_pair_used THEN
            UPDATE pos_device_tokens
               SET revoked_at = now()
             WHERE tenant_id = v_device.tenant_id AND device_id = v_device.id AND revoked_at IS NULL;
            UPDATE pos_devices
               SET status = 'revoked',
                   revoked_at = now(),
                   code_hash = NULL,
                   code_expires_at = NULL,
                   updated_at = now()
             WHERE tenant_id = v_device.tenant_id AND id = v_device.id;
            RETURN QUERY SELECT v_device.id, v_device.tenant_id, v_device.store_id, 'reused'::text;
            RETURN;
        END IF;

        -- A retry: the pair we made last time never reached the till, so cancel it.
        UPDATE pos_device_tokens
           SET revoked_at = now()
         WHERE tenant_id = v_token.tenant_id
           AND device_id = v_token.device_id
           AND pair_id = v_token.replaced_by_pair_id
           AND revoked_at IS NULL;
    END IF;

    -- Spending a refresh token counts as using it; the first spend stays on record.
    UPDATE pos_device_tokens
       SET replaced_at = COALESCE(replaced_at, now()),
           first_used_at = COALESCE(first_used_at, now()),
           replaced_by_pair_id = v_pair
     WHERE id = v_token.id;

    INSERT INTO pos_device_tokens (tenant_id, device_id, kind, token_hash, expires_at, pair_id)
    VALUES (v_device.tenant_id, v_device.id, 'access', p_access_hash, p_access_expires_at, v_pair),
           (v_device.tenant_id, v_device.id, 'refresh', p_refresh_hash, p_refresh_expires_at, v_pair);

    UPDATE pos_devices
       SET last_seen_at = now()
     WHERE tenant_id = v_device.tenant_id AND id = v_device.id;

    RETURN QUERY SELECT v_device.id, v_device.tenant_id, v_device.store_id, 'ok'::text;
END;
$$;
