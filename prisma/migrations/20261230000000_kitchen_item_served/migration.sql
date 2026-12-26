-- Kitchen orders (docs/kitchen-orders.md): a till can serve the dishes of an order one at a time.
-- The order itself is served (kitchen_orders.served_at) once its last dish is.

ALTER TABLE public.kitchen_order_items
    ADD COLUMN served_at timestamp with time zone;
