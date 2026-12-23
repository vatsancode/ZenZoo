-- "Add money in": money put into an account that no sale, payment or transfer recorded, such as
-- the owner adding cash. Each one carries a reason and is never edited or deleted.

CREATE TABLE public.account_deposits (
    id uuid DEFAULT uuidv7() NOT NULL,
    tenant_id uuid NOT NULL,
    store_id uuid NOT NULL,
    account_id uuid NOT NULL,
    amount numeric(14,2) NOT NULL,
    deposit_date date DEFAULT CURRENT_DATE NOT NULL,
    reason character varying(500) NOT NULL,
    created_by uuid NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT account_deposits_pkey PRIMARY KEY (id),
    CONSTRAINT account_deposits_amount_check CHECK (amount > 0),
    CONSTRAINT account_deposits_reason_check CHECK (btrim(reason) <> ''),
    CONSTRAINT account_deposits_tenant_id_fkey FOREIGN KEY (tenant_id) REFERENCES public.tenants(id),
    CONSTRAINT account_deposits_store_fk FOREIGN KEY (tenant_id, store_id) REFERENCES public.stores(tenant_id, id),
    CONSTRAINT account_deposits_account_fk FOREIGN KEY (tenant_id, account_id) REFERENCES public.payment_accounts(tenant_id, id),
    CONSTRAINT account_deposits_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);

CREATE INDEX idx_account_deposits_account ON public.account_deposits USING btree (tenant_id, account_id);

ALTER TABLE public.account_deposits ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON public.account_deposits
    USING ((tenant_id = public.app_current_tenant_id()))
    WITH CHECK ((tenant_id = public.app_current_tenant_id()));

REVOKE ALL ON TABLE public.account_deposits FROM PUBLIC;
GRANT SELECT, INSERT ON TABLE public.account_deposits TO app_role;

ALTER TABLE public.account_ledger DROP CONSTRAINT account_ledger_kind_check;
ALTER TABLE public.account_ledger ADD CONSTRAINT account_ledger_kind_check CHECK ((kind)::text = ANY ((ARRAY[
    'starting_balance', 'opening_balance', 'opening_correction',
    'sale_payment', 'sale_void', 'sale_refund', 'customer_payment',
    'purchase_payment', 'expense_payment', 'expense_reversal',
    'transfer_in', 'transfer_out', 'money_in', 'other'
])::text[]));

CREATE TRIGGER trg_account_deposits_account_store_check BEFORE INSERT ON public.account_deposits
    FOR EACH ROW EXECUTE FUNCTION public.payment_account_store_check('store_id', 'account_id');

CREATE FUNCTION public.account_deposits_apply_balance() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    PERFORM public.adjust_account_balance(NEW.account_id, NEW.amount, 'money_in', NEW.id, NEW.store_id);
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_account_deposits_apply_balance BEFORE INSERT ON public.account_deposits
    FOR EACH ROW EXECUTE FUNCTION public.account_deposits_apply_balance();
