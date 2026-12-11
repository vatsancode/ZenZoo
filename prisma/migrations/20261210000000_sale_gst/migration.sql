-- Sale records can hold GST (docs/gst-plan.md). Existing sales carry none, so they get rate 0 and
-- satisfy the new rules unchanged.
--
-- tax_amount may now be inside the price (gst_included) as well as added on top of it.

ALTER TABLE public.sale_items
    ADD COLUMN gst_rate     numeric(5,2) DEFAULT 0 NOT NULL,
    ADD COLUMN gst_included boolean DEFAULT false NOT NULL,
    ADD COLUMN hsn_code     character varying(8),
    ADD CONSTRAINT sale_items_gst_rate_check CHECK (gst_rate >= 0 AND gst_rate <= 100),
    DROP CONSTRAINT sale_items_line_total_check,
    ADD CONSTRAINT sale_items_line_total_check CHECK (
        line_total = round(
            quantity * unit_price - discount_amount
            + CASE WHEN gst_included THEN 0 ELSE tax_amount END, 2));

-- The store's GST details on the day, as printed on that bill. All empty: not a GST bill.
-- The header total rule moves into check_sale_totals, which can see which lines include their tax.
ALTER TABLE public.sales
    ADD COLUMN gstin             character varying(15),
    ADD COLUMN gst_business_name character varying(200),
    ADD COLUMN gst_address       character varying(300),
    DROP CONSTRAINT sales_total_amount_check;

CREATE OR REPLACE FUNCTION public.check_sale_totals(p_sale_id uuid) RETURNS void
    LANGUAGE plpgsql
    AS $$
DECLARE
    s       sales%ROWTYPE;
    v_sub   NUMERIC;
    v_disc  NUMERIC;
    v_share NUMERIC;
    v_tax   NUMERIC;
    v_added NUMERIC;
BEGIN
    SELECT * INTO s FROM sales WHERE id = p_sale_id;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT COALESCE(SUM(round(quantity * unit_price, 2)), 0),
           COALESCE(SUM(discount_amount), 0),
           COALESCE(SUM(bill_discount_share), 0),
           COALESCE(SUM(tax_amount), 0),
           COALESCE(SUM(tax_amount) FILTER (WHERE NOT gst_included), 0)
      INTO v_sub, v_disc, v_share, v_tax, v_added
      FROM sale_items
     WHERE sale_id = p_sale_id;

    IF s.subtotal_amount <> v_sub
       OR s.discount_amount <> v_disc
       OR s.bill_discount_amount <> v_share
       OR s.tax_amount <> v_tax
       OR s.total_amount <> v_sub - v_disc + v_added THEN
        RAISE EXCEPTION 'sale % header totals do not match its line items', p_sale_id;
    END IF;
END;
$$;
