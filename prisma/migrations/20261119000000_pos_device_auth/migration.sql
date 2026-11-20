-- POS device sign-in: the three database functions a paired till uses before it has a tenant.
--
-- A tablet only ever holds a code or a token, never a tenant, so row-level security would hide
-- every row from it. Like find_agent_actor, these run as the table owner (SECURITY DEFINER) and
-- are the only doors that look across tenants. Nothing else about pos_devices or pos_device_tokens
-- is opened up.
--
-- Raw codes and tokens never reach the database: the server hashes them first (SHA-256) and the
-- server also makes the new tokens, so the functions only ever see hashes and expiry times.

-- 0. Retry support for a lost reply. When a code is used, the tablet's own random key and the code are
--    remembered (hashed) next to the device, so the same tablet can ask again for a short while and
--    get a fresh pair of tokens. Nobody else can: they'd need both the code and the key.
ALTER TABLE public.pos_devices
    ADD COLUMN redeemed_code_hash character varying(64),
    ADD COLUMN redeemed_key_hash character varying(64),
    ADD CONSTRAINT pos_devices_redeemed_check CHECK ((redeemed_code_hash IS NULL) = (redeemed_key_hash IS NULL));

-- 0b. Telling a lost reply from a stolen copy when a refresh token is swapped. Every swap hands out a
--     new "pair" (an access and a refresh token sharing a pair_id). The old refresh token remembers
--     which pair replaced it (replaced_by_pair_id), and each token records when it was first used
--     (first_used_at - the first request that carried it, or the swap that spent it). A pair that
--     was never used was never received, so asking again with the old token is a retry, not theft.
ALTER TABLE public.pos_device_tokens
    ADD COLUMN pair_id uuid,
    ADD COLUMN first_used_at timestamp with time zone,
    ADD COLUMN replaced_by_pair_id uuid;

-- 1. Pairing: swaps a one-time code for an active device and its first pair of tokens, in a single
--    step. The code is cleared as it is used, so it works once; and because the tokens are saved in
--    the same step, a device can never end up paired but without keys. Returns nothing when the
--    code is unknown, expired, already used, or the device's store is switched off.
--    If the reply was lost, the same tablet (same code and same p_key_hash) can ask again within
--    p_retry_seconds of pairing: its earlier tokens are cancelled and a fresh pair is saved.
CREATE FUNCTION public.redeem_pos_device_code(
    p_code_hash character varying,
    p_key_hash character varying,
    p_access_hash character varying,
    p_access_expires_at timestamp with time zone,
    p_refresh_hash character varying,
    p_refresh_expires_at timestamp with time zone,
    p_retry_seconds integer DEFAULT 120
) RETURNS TABLE(device_id uuid, tenant_id uuid, store_id uuid, device_name character varying, store_name character varying)
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
#variable_conflict use_column
DECLARE
    v_device pos_devices%ROWTYPE;
    v_store_name character varying;
BEGIN
    -- One UPDATE decides who gets the code: two people sending it at once can't both match.
    UPDATE pos_devices d
       SET status = 'active',
           paired_at = now(),
           last_seen_at = now(),
           code_hash = NULL,
           code_expires_at = NULL,
           redeemed_code_hash = p_code_hash,
           redeemed_key_hash = p_key_hash,
           updated_at = now()
      FROM stores s
     WHERE d.code_hash = p_code_hash
       AND d.status = 'pending'
       AND d.code_expires_at > now()
       AND s.tenant_id = d.tenant_id
       AND s.id = d.store_id
       AND s.status = 'active'
    RETURNING d.* INTO v_device;

    IF NOT FOUND THEN
        -- Not a fresh code. Is it the same tablet asking again because it missed the answer?
        SELECT d.* INTO v_device
          FROM pos_devices d
          JOIN stores s ON s.tenant_id = d.tenant_id AND s.id = d.store_id
         WHERE d.redeemed_code_hash = p_code_hash
           AND d.redeemed_key_hash = p_key_hash
           AND d.status = 'active'
           AND d.paired_at > now() - make_interval(secs => p_retry_seconds)
           AND s.status = 'active'
         FOR UPDATE OF d;
        IF NOT FOUND THEN
            RETURN;
        END IF;
        -- The tokens the tablet never saw must not stay usable.
        UPDATE pos_device_tokens
           SET revoked_at = now()
         WHERE tenant_id = v_device.tenant_id AND device_id = v_device.id AND revoked_at IS NULL;
    END IF;

    INSERT INTO pos_device_tokens (tenant_id, device_id, kind, token_hash, expires_at)
    VALUES (v_device.tenant_id, v_device.id, 'access', p_access_hash, p_access_expires_at),
           (v_device.tenant_id, v_device.id, 'refresh', p_refresh_hash, p_refresh_expires_at);

    SELECT s.name INTO v_store_name
      FROM stores s
     WHERE s.tenant_id = v_device.tenant_id AND s.id = v_device.store_id;

    RETURN QUERY SELECT v_device.id, v_device.tenant_id, v_device.store_id, v_device.name, v_store_name;
END;
$$;

REVOKE ALL ON FUNCTION public.redeem_pos_device_code(character varying, character varying, character varying, timestamp with time zone, character varying, timestamp with time zone, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.redeem_pos_device_code(character varying, character varying, character varying, timestamp with time zone, character varying, timestamp with time zone, integer) TO app_role;

-- 2. Every later request: turns the access token a till sends into the device, store and tenant it
--    belongs to. Returns nothing for an unknown, expired or revoked token, or when the device is
--    switched off or its store is. It also notes that the till was seen, at most once every five
--    minutes, so "last seen" in Admin stays current without a write on every request. The first time
--    a token is seen its first_used_at is stamped: that proves the till received it.
CREATE FUNCTION public.find_pos_device(p_token_hash character varying)
RETURNS TABLE(device_id uuid, tenant_id uuid, store_id uuid, token_id uuid)
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
#variable_conflict use_column
BEGIN
    RETURN QUERY
    WITH hit AS (
        SELECT d.id AS hit_device, d.tenant_id AS hit_tenant, d.store_id AS hit_store, t.id AS hit_token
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
    SELECT hit.hit_device, hit.hit_tenant, hit.hit_store, hit.hit_token FROM hit;
END;
$$;

REVOKE ALL ON FUNCTION public.find_pos_device(character varying) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_pos_device(character varying) TO app_role;

-- 3. Renewing: swaps a refresh token for a new pair. The old refresh token is marked replaced and
--    remembers the pair that replaced it. Returns:
--      outcome 'ok'      - new tokens were saved; the server hands them to the till.
--      outcome 'reused'  - a stolen copy is being replayed (see below). Every token of the device is
--                          cancelled and the device is switched off, so Admin shows it as revoked.
--      nothing           - unknown, expired or revoked token, or the device is switched off.
--
--    An already-swapped refresh token coming back is judged by one question, not by the clock: did
--    the till ever use the pair it was swapped for? A pair counts as used when any of its tokens
--    has been seen (first_used_at) or its refresh token was itself swapped.
--      - Never used: the till never received that pair (the reply was lost), so this is a retry.
--        The unused pair is cancelled and a fresh one saved - however late the retry is.
--      - Used: the till moved on with the newer pair, so a stale token coming back is a replay.
CREATE FUNCTION public.rotate_pos_refresh_token(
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
        SELECT COALESCE(bool_or(t.first_used_at IS NOT NULL OR t.replaced_at IS NOT NULL), false)
          INTO v_pair_used
          FROM pos_device_tokens t
         WHERE t.tenant_id = v_token.tenant_id
           AND t.device_id = v_token.device_id
           AND t.pair_id = v_token.replaced_by_pair_id;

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

REVOKE ALL ON FUNCTION public.rotate_pos_refresh_token(character varying, character varying, timestamp with time zone, character varying, timestamp with time zone) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rotate_pos_refresh_token(character varying, character varying, timestamp with time zone, character varying, timestamp with time zone) TO app_role;
