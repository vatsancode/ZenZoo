-- A till numbers its own receipts (T3-000042), so a sale can be printed with no connection. The
-- server hands out the prefix: every successful pairing gets the store's next one. A tablet that
-- was wiped and paired again starts counting from 1 under a new prefix, so a number is never
-- repeated. A retried pairing (lost reply) does not change paired_at, so it keeps its prefix.
ALTER TABLE public.pos_devices ADD COLUMN receipt_prefix character varying(10);

CREATE UNIQUE INDEX pos_devices_store_receipt_prefix_unique
    ON public.pos_devices (tenant_id, store_id, receipt_prefix)
    WHERE receipt_prefix IS NOT NULL;

-- The store's counter is the receipt_counters row 'TILL': last_number is the last prefix given out.
CREATE FUNCTION public.pos_devices_assign_receipt_prefix() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
DECLARE
    v_number integer;
BEGIN
    IF NEW.status = 'active' AND NEW.paired_at IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.paired_at IS DISTINCT FROM OLD.paired_at) THEN
        INSERT INTO public.receipt_counters AS rc (tenant_id, store_id, prefix, last_number)
        VALUES (NEW.tenant_id, NEW.store_id, 'TILL', 1)
        ON CONFLICT (tenant_id, store_id, prefix)
        DO UPDATE SET last_number = rc.last_number + 1
        RETURNING rc.last_number INTO v_number;
        NEW.receipt_prefix := 'T' || v_number;
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_pos_devices_assign_receipt_prefix
    BEFORE INSERT OR UPDATE ON public.pos_devices
    FOR EACH ROW EXECUTE FUNCTION public.pos_devices_assign_receipt_prefix();

-- Tills already paired get one now, in the order they were paired, so none has to pair again.
DO $$
DECLARE
    v_device record;
    v_number integer;
BEGIN
    FOR v_device IN
        SELECT id, tenant_id, store_id
          FROM public.pos_devices
         WHERE status = 'active' AND paired_at IS NOT NULL
         ORDER BY paired_at, id
    LOOP
        INSERT INTO public.receipt_counters AS rc (tenant_id, store_id, prefix, last_number)
        VALUES (v_device.tenant_id, v_device.store_id, 'TILL', 1)
        ON CONFLICT (tenant_id, store_id, prefix)
        DO UPDATE SET last_number = rc.last_number + 1
        RETURNING rc.last_number INTO v_number;
        UPDATE public.pos_devices SET receipt_prefix = 'T' || v_number WHERE id = v_device.id;
    END LOOP;
END;
$$;
