-- The till's catalogue pull asks "what changed in my store after this (updated_at, id)?" over
-- sellables and variants (see server/api/src/pos/catalogueSync.ts). These indexes let that walk the
-- changes in order without scanning the whole store.
CREATE INDEX idx_sellables_store_changed ON public.sellables (tenant_id, store_id, updated_at, id);
CREATE INDEX idx_variants_store_changed ON public.variants (tenant_id, store_id, updated_at, id);
