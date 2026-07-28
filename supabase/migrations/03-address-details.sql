-- ============================================================
-- REVERSE — the extra bits of an address
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query ->
-- paste this whole file -> Run.
--
-- Run this AFTER 02-addresses.sql. Safe to run again.
--
-- "line" already held the whole address as one piece of text. These columns
-- keep the parts separately, so the delivery partner sees the flat number and
-- the landmark rather than a wall of words.
-- ============================================================

alter table addresses add column if not exists building     text;  -- flat / floor
alter table addresses add column if not exists street       text;  -- road name
alter table addresses add column if not exists area         text;  -- locality from the map
alter table addresses add column if not exists instructions text;  -- "ring the top bell"

-- Done. You should see "Success. No rows returned".
