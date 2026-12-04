-- Step E: admin deals with till sales that need attention (docs/pos-step-e-logic.md). A flag is
-- marked as checked; a held sale is saved on a retry or settled by hand. Who did it and why are
-- kept. resolved_by is the person's user id; it is left without a foreign key, as the closing of a
-- short-stock flag by the system has no person.

ALTER TABLE public.sale_flags
    ADD COLUMN resolved_by     uuid,
    ADD COLUMN resolution_note text,
    ADD CONSTRAINT sale_flags_resolution_note_check
        CHECK (resolution_note IS NULL OR length(resolution_note) <= 500);

ALTER TABLE public.held_sales
    ADD COLUMN resolved_by     uuid,
    -- 'saved' when a retry turned it into a sale, 'settled' when someone dealt with it another way.
    ADD COLUMN resolution      character varying(10),
    ADD COLUMN resolution_note text,
    ADD CONSTRAINT held_sales_resolution_check
        CHECK ((resolved_at IS NULL) = (resolution IS NULL)
               AND (resolution IS NULL OR resolution IN ('saved', 'settled'))),
    ADD CONSTRAINT held_sales_settled_note_check
        CHECK (resolution IS DISTINCT FROM 'settled' OR length(trim(coalesce(resolution_note, ''))) > 0),
    ADD CONSTRAINT held_sales_resolution_note_check
        CHECK (resolution_note IS NULL OR length(resolution_note) <= 500);

CREATE INDEX idx_held_sales_open ON public.held_sales (tenant_id, store_id, received_at)
    WHERE resolved_at IS NULL;
