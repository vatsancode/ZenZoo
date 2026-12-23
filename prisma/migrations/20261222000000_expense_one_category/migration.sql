-- One category per bill (docs/expense-chunks.md, chunk 1). A bill can still list several lines -
-- a description and an amount each - but they all sit under the bill's one category, so filtering
-- or adding up by category always counts whole bills and every figure agrees.

ALTER TABLE public.expenses ADD COLUMN expense_category_id uuid;

-- Existing bills (development data only; nothing is in production) take the category of their
-- biggest line. A bill that mixed categories keeps all its lines under that one.
UPDATE public.expenses e
   SET expense_category_id = (
        SELECT l.expense_category_id
          FROM public.expense_lines l
         WHERE l.tenant_id = e.tenant_id AND l.expense_id = e.id
         ORDER BY l.amount DESC, l.position
         LIMIT 1);

ALTER TABLE public.expenses
    ALTER COLUMN expense_category_id SET NOT NULL,
    ADD CONSTRAINT expenses_category_fk FOREIGN KEY (tenant_id, expense_category_id)
        REFERENCES public.expense_categories(tenant_id, id) ON DELETE RESTRICT;

CREATE INDEX idx_expenses_category ON public.expenses USING btree (tenant_id, store_id, expense_category_id);

-- The lines lose their own category (its foreign key and index go with the column).
ALTER TABLE public.expense_lines DROP COLUMN expense_category_id;
