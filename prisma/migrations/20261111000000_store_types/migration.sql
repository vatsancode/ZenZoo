-- What kind of business a store is. A table, not a fixed list, so a new kind is one row and no
-- code change. It is shared by every tenant (no tenant_id), so the app can only read it; kinds
-- are added by a migration or the platform. Later this is what decides which modules a store
-- gets, so it is kept as its own table to hang that off.
--
-- A store's type is chosen when the store is created and is not changed afterwards.
-- 'retired' hides a kind from the "create a store" choices without breaking stores that have it.

CREATE TABLE public.store_types (
    code character varying(30) NOT NULL,
    name character varying(60) NOT NULL,
    sort_order integer DEFAULT 0 NOT NULL,
    status character varying(20) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT store_types_pkey PRIMARY KEY (code),
    CONSTRAINT store_types_name_unique UNIQUE (name),
    CONSTRAINT store_types_code_format_check CHECK (((code)::text ~ '^[a-z0-9_]+$'::text)),
    CONSTRAINT store_types_status_check CHECK (((status)::text = ANY ((ARRAY['active'::character varying, 'retired'::character varying])::text[])))
);

INSERT INTO public.store_types (code, name, sort_order) VALUES
    ('retail', 'Retail', 1),
    ('cafe_restaurant', 'Cafe & Restaurant', 2),
    ('service', 'Service', 3),
    ('agriculture', 'Agriculture', 4);

-- Every store that exists today is a retail store.
ALTER TABLE public.stores
    ADD COLUMN store_type character varying(30) DEFAULT 'retail'::character varying NOT NULL;

ALTER TABLE public.stores
    ADD CONSTRAINT stores_store_type_fkey FOREIGN KEY (store_type) REFERENCES public.store_types(code);

CREATE INDEX idx_stores_store_type ON public.stores USING btree (store_type);

REVOKE ALL ON TABLE public.store_types FROM PUBLIC;
GRANT SELECT ON TABLE public.store_types TO app_role;
