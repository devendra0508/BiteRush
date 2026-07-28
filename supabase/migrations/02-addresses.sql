--d


create table if not exists addresses (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles(id) on delete cascade,

  label      text not null default 'Other',   
  line       text not null,                   
  city       text,
  lat        double precision,
  lng        double precision,

  created_at timestamptz not null default now()
);

create index if not exists addresses_user_idx on addresses (user_id, created_at desc);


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


