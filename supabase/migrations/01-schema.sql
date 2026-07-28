-- ============================================================
-- REVERSE — the whole database, in one file.
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query ->
-- paste this whole file -> Run.
--
-- It builds every table, every security rule, and the image store.
-- It deletes any old Reverse tables first, so it is safe to run again
-- if something goes wrong.
-- ============================================================


-- ------------------------------------------------------------
-- 0. Start from a clean slate
-- ------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists handle_new_user() cascade;

drop table if exists split_payments cascade;
drop table if exists order_items    cascade;
drop table if exists orders         cascade;
drop table if exists menu_items     cascade;
drop table if exists restaurants    cascade;
drop table if exists profiles       cascade;

-- Dropping a type also drops the helper functions that use it.
drop type if exists user_role      cascade;
drop type if exists order_status   cascade;
drop type if exists payment_method cascade;
drop type if exists payment_state  cascade;
drop type if exists item_category  cascade;

-- Lets Postgres generate random ids for us.
create extension if not exists pgcrypto;


-- ------------------------------------------------------------
-- 1. Fixed lists of allowed values
--    A "type" here is just a short list of words a column is
--    allowed to hold, so a typo can never reach the database.
-- ------------------------------------------------------------
create type user_role      as enum ('owner','customer');
create type order_status   as enum ('placed','preparing','out_for_delivery','delivered','cancelled');
create type payment_method as enum ('razorpay','cod','split_upi');
create type payment_state  as enum ('pending','paid','failed');
create type item_category  as enum ('main','side','drink','dessert');


-- ------------------------------------------------------------
-- 2. PROFILES — every user, their role, and where they are
-- ------------------------------------------------------------
create table profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  role          user_role not null default 'customer',
  full_name     text,
  phone         text,
  city          text,               -- filled in by the location bar
  location_lat  double precision,
  location_lng  double precision,
  created_at    timestamptz not null default now()
);

-- When somebody signs up, make their profile row automatically.
-- The name/phone/role come from the sign-up form.
create function handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, role, full_name, phone)
  values (
    new.id,
    coalesce((new.raw_user_meta_data->>'role')::user_role, 'customer'),
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'phone'
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();


-- ------------------------------------------------------------
-- 3. RESTAURANTS
-- ------------------------------------------------------------
create table restaurants (
  id          uuid primary key default gen_random_uuid(),
  owner_id    uuid not null references profiles(id) on delete cascade,
  name        text not null,
  description text,
  cuisine     text,                          -- "South Indian", "Punjabi"…
  address     text,
  city        text not null,                 -- the home feed filters on this
  lat         double precision,
  lng         double precision,
  image_url   text,
  rating      numeric(2,1) default 4.2 check (rating between 0 and 5),
  is_open     boolean not null default true,
  created_at  timestamptz not null default now()
);


-- ------------------------------------------------------------
-- 4. MENU_ITEMS — dishes, including Leftover Rescue settings
-- ------------------------------------------------------------
create table menu_items (
  id                  uuid primary key default gen_random_uuid(),
  restaurant_id       uuid not null references restaurants(id) on delete cascade,
  name                text not null,
  description         text,
  price               numeric(10,2) not null check (price >= 0),
  category            item_category not null default 'main',
  image_url           text,
  is_available        boolean not null default true,

  is_rescue_deal      boolean not null default false,
  rescue_discount_pct int check (rescue_discount_pct between 1 and 90),
  rescue_active_from  timestamptz,

  created_at          timestamptz not null default now(),

  -- A rescue deal makes no sense without both a discount and a start time.
  constraint rescue_needs_both check (
    not is_rescue_deal
    or (rescue_discount_pct is not null and rescue_active_from is not null)
  )
);


-- ------------------------------------------------------------
-- 5. ORDERS
-- ------------------------------------------------------------
create table orders (
  id                  uuid primary key default gen_random_uuid(),
  customer_id         uuid not null references profiles(id) on delete cascade,
  restaurant_id       uuid not null references restaurants(id) on delete restrict,
  status              order_status not null default 'placed',

  subtotal            numeric(10,2) not null check (subtotal >= 0),
  delivery_fee        numeric(10,2) not null default 0,
  tax                 numeric(10,2) not null default 0,
  total               numeric(10,2) not null check (total >= 0),

  payment_method      payment_method not null,
  payment_status      payment_state not null default 'pending',
  razorpay_order_id   text,          -- filled in by the Edge Function
  razorpay_payment_id text,

  delivery_lat        double precision,
  delivery_lng        double precision,
  delivery_address    text,

  is_split            boolean not null default false,
  created_at          timestamptz not null default now(),

  -- Cash on delivery is only offered on orders of Rs 500 or more.
  constraint cod_minimum check (payment_method <> 'cod' or total >= 500)
);


-- ------------------------------------------------------------
-- 6. ORDER_ITEMS — the dishes inside an order
-- ------------------------------------------------------------
create table order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references orders(id) on delete cascade,
  menu_item_id  uuid references menu_items(id) on delete set null,
  name_snapshot text not null,           -- kept in case the dish is deleted later
  qty           int not null check (qty > 0),
  unit_price    numeric(10,2) not null,  -- the price actually paid at the time
  assigned_to   text                     -- Split Cart: whose dish this is
);


-- ------------------------------------------------------------
-- 7. SPLIT_PAYMENTS — who owes how much
-- ------------------------------------------------------------
create table split_payments (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references orders(id) on delete cascade,
  person_name text not null,
  amount      numeric(10,2) not null check (amount >= 0),
  is_paid     boolean not null default false,
  paid_at     timestamptz,
  unique (order_id, person_name)
);


-- ------------------------------------------------------------
-- 8. Indexes — make the lookups the app does most often fast
-- ------------------------------------------------------------
create index on restaurants (owner_id);
create index on restaurants (city);
create index on menu_items  (restaurant_id);
create index on orders      (customer_id, created_at desc);
create index on orders      (restaurant_id, created_at desc);
create index on order_items (order_id);

-- Lets order status stream live to the customer's screen.
alter publication supabase_realtime add table orders;
alter publication supabase_realtime add table split_payments;


-- ============================================================
-- 9. ROW LEVEL SECURITY
--    Locks every table by default, then opens exactly the doors
--    each person needs. This is what stops a customer reading
--    someone else's orders, even if the app has a bug.
-- ============================================================
alter table profiles       enable row level security;
alter table restaurants    enable row level security;
alter table menu_items     enable row level security;
alter table orders         enable row level security;
alter table order_items    enable row level security;
alter table split_payments enable row level security;


-- ---------- Helper functions ----------
-- These run with extra privileges so that a rule which checks another
-- table does not trigger that table's own rules and loop forever.

create or replace function my_role()
returns user_role language sql security definer stable set search_path = public as $$
  select role from profiles where id = auth.uid();
$$;

create or replace function is_owner_of(r_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from restaurants
                 where id = r_id and owner_id = auth.uid());
$$;

create or replace function can_see_order(o_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from orders o
    join restaurants r on r.id = o.restaurant_id
    where o.id = o_id
      and (o.customer_id = auth.uid() or r.owner_id = auth.uid())
  );
$$;

create or replace function placed_order(o_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (select 1 from orders
                 where id = o_id and customer_id = auth.uid());
$$;

create or replace function is_my_customer(p_id uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from orders o
    join restaurants r on r.id = o.restaurant_id
    where o.customer_id = p_id and r.owner_id = auth.uid()
  );
$$;


-- ---------- PROFILES ----------
create policy "read my own profile" on profiles
  for select to authenticated using (id = auth.uid());

create policy "owners can see their customers" on profiles
  for select to authenticated using (is_my_customer(id));

create policy "update my own profile" on profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());


-- ---------- RESTAURANTS ----------
-- Logged-in users can see every restaurant; only owners touch their own.
create policy "logged in users can view restaurants" on restaurants
  for select to authenticated using (true);

create policy "owners create their own restaurant" on restaurants
  for insert to authenticated with check (owner_id = auth.uid() and my_role() = 'owner');

create policy "owners edit their own restaurant" on restaurants
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "owners delete their own restaurant" on restaurants
  for delete to authenticated using (owner_id = auth.uid());


-- ---------- MENU_ITEMS ----------
create policy "logged in users can view menus" on menu_items
  for select to authenticated using (true);

create policy "owners add menu items" on menu_items
  for insert to authenticated with check (is_owner_of(restaurant_id));

create policy "owners edit menu items" on menu_items
  for update to authenticated using (is_owner_of(restaurant_id)) with check (is_owner_of(restaurant_id));

create policy "owners delete menu items" on menu_items
  for delete to authenticated using (is_owner_of(restaurant_id));


-- ---------- ORDERS ----------
create policy "see my orders or my restaurant's orders" on orders
  for select to authenticated using (customer_id = auth.uid() or is_owner_of(restaurant_id));

create policy "customers place their own orders" on orders
  for insert to authenticated with check (customer_id = auth.uid() and my_role() = 'customer');

create policy "owners update the order status" on orders
  for update to authenticated using (is_owner_of(restaurant_id)) with check (is_owner_of(restaurant_id));


-- ---------- ORDER_ITEMS ----------
create policy "see items of orders I can see" on order_items
  for select to authenticated using (can_see_order(order_id));

create policy "customers add items to their own order" on order_items
  for insert to authenticated with check (placed_order(order_id));

create policy "customers edit items on their own order" on order_items
  for update to authenticated using (placed_order(order_id)) with check (placed_order(order_id));


-- ---------- SPLIT_PAYMENTS ----------
create policy "see splits of orders I can see" on split_payments
  for select to authenticated using (can_see_order(order_id));

create policy "customers create their own splits" on split_payments
  for insert to authenticated with check (placed_order(order_id));

create policy "customers mark splits paid" on split_payments
  for update to authenticated using (placed_order(order_id)) with check (placed_order(order_id));


-- ============================================================
-- 10. IMAGE STORAGE — one public bucket for food photos
-- ============================================================
insert into storage.buckets (id, name, public)
values ('images', 'images', true)
on conflict (id) do nothing;

drop policy if exists "anyone can view images"            on storage.objects;
drop policy if exists "logged in users can upload images" on storage.objects;
drop policy if exists "users can replace their own images" on storage.objects;
drop policy if exists "users can delete their own images"  on storage.objects;

create policy "anyone can view images" on storage.objects
  for select using (bucket_id = 'images');

create policy "logged in users can upload images" on storage.objects
  for insert to authenticated with check (bucket_id = 'images');

create policy "users can replace their own images" on storage.objects
  for update to authenticated using (bucket_id = 'images' and owner = auth.uid());

create policy "users can delete their own images" on storage.objects
  for delete to authenticated using (bucket_id = 'images' and owner = auth.uid());


-- Done. You should see "Success. No rows returned".
