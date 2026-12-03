-- The till pulls "customers that changed after my bookmark" (server/api/src/pos/customerSync.ts).
-- A balance is the sum of customer_credit_ledger, so a sale, payment, return or void changes what
-- the till must show without touching the customer's row. This moves the customer's updated_at on
-- every ledger entry, so the one bookmark covers profile and balance changes alike.
CREATE FUNCTION public.customer_credit_ledger_touch_customer() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
  UPDATE public.customers
     SET updated_at = now()
   WHERE tenant_id = NEW.tenant_id AND id = NEW.customer_id;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_customer_credit_ledger_touch_customer
    AFTER INSERT ON public.customer_credit_ledger
    FOR EACH ROW EXECUTE FUNCTION public.customer_credit_ledger_touch_customer();

-- Lets the pull walk the changes in order without scanning every customer.
CREATE INDEX idx_customers_tenant_changed ON public.customers (tenant_id, updated_at, id);
