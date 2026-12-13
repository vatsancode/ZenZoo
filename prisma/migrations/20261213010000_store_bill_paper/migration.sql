-- The paper a store's admin bills print on (docs/admin-bill-printing-plan.md): an A4 page, or an
-- 80 mm or 58 mm receipt roll. Every store starts on A4; it is changed in Edit store.

ALTER TABLE public.stores
    ADD COLUMN bill_paper character varying(10) DEFAULT 'a4' NOT NULL,
    ADD CONSTRAINT stores_bill_paper_check CHECK (bill_paper IN ('a4', 'roll80', 'roll58'));
