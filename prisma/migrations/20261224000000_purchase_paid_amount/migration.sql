-- How much of each purchase has been paid, kept on the purchase itself so the Purchases and
-- Expenses lists can say Paid, Partly paid or To pay without adding up payments for every row.
-- purchase_payments is write-once (no edits or deletes), so adding each new payment is enough.

ALTER TABLE public.purchases
    ADD COLUMN paid_amount numeric(14,2) DEFAULT 0 NOT NULL,
    ADD CONSTRAINT purchases_paid_amount_check CHECK (paid_amount >= 0);

CREATE FUNCTION public.purchase_payments_add_to_purchase() RETURNS trigger
    LANGUAGE plpgsql
    AS $$
BEGIN
    UPDATE purchases
       SET paid_amount = paid_amount + NEW.amount
     WHERE id = NEW.purchase_id AND tenant_id = NEW.tenant_id;
    RETURN NULL;
END;
$$;

CREATE TRIGGER trg_purchase_payments_add_to_purchase AFTER INSERT ON public.purchase_payments FOR EACH ROW EXECUTE FUNCTION public.purchase_payments_add_to_purchase();

-- Payments recorded before today.
UPDATE public.purchases p
   SET paid_amount = paid.amount
  FROM (SELECT purchase_id, sum(amount) AS amount FROM public.purchase_payments GROUP BY purchase_id) paid
 WHERE paid.purchase_id = p.id;
