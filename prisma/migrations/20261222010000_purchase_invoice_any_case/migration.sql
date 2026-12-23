-- docs/purchase-chunks.md, chunk 3. The purchase form no longer downloads every purchase to look
-- for a repeated invoice number; the database is the one check. The form's old check ignored
-- capital letters ("INV1" and "inv1" were the same invoice), so this rule does too. Spaces round
-- the number are already trimmed by the server before saving.

DROP INDEX public.idx_purchases_supplier_reference_unique;

CREATE UNIQUE INDEX idx_purchases_supplier_reference_unique
    ON public.purchases USING btree (tenant_id, supplier_id, lower(reference_number))
    WHERE ((reference_number IS NOT NULL) AND ((status)::text <> 'cancelled'::text));
