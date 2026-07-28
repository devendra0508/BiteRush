-- ============================================================
-- REVERSE — the extra bits of an address


alter table addresses add column if not exists building     text;  -- flat / floor
alter table addresses add column if not exists street       text;  -- road name
alter table addresses add column if not exists area         text;  -- locality from the map
alter table addresses add column if not exists instructions text;  -- "ring the top bell"

-- Done. 
