-- ============================================================
-- REVERSE — saved addresses (Home / Work / anywhere else)
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query ->
-- paste this whole file -> Run.
--
-- Run this AFTER 01-schema.sql. Safe to run again.
-- ============================================================

create table if not exists addresses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,

  label      text not null default 'Other',   -- Home, Work, or anything they type
  line       text not null,                   -- the full address, as one line
  city       text,                            -- what the restaurant feed matches on
  lat        double precision,
  lng        double precision,

  created_at timestamptz not null default now()
);

create index if not exists addresses_user_idx on addresses (user_id, created_at desc);


-- ---------- Only you can see your own addresses ----------
alter table addresses enable row level security;

drop policy if exists "read my addresses"   on addresses;
drop policy if exists "add my addresses"    on addresses;
drop policy if exists "edit my addresses"   on addresses;
drop policy if exists "delete my addresses" on addresses;

create policy "read my addresses" on addresses
  for select to authenticated using (user_id = auth.uid());

create policy "add my addresses" on addresses
  for insert to authenticated with check (user_id = auth.uid());

create policy "edit my addresses" on addresses
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "delete my addresses" on addresses
  for delete to authenticated using (user_id = auth.uid());

-- Done. You should see "Success. No rows returned".
