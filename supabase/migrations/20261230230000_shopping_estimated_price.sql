-- Optional per-item estimated price on shopping_items (nullable for full backward compatibility)
alter table public.shopping_items
  add column if not exists estimated_price numeric
  check (estimated_price is null or (estimated_price >= 0 and estimated_price <= 100000000));
