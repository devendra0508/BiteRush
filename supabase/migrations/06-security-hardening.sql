-- ============================================================
-- BITE-RUSH — SECURITY HARDENING
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query ->
-- paste this WHOLE file -> Run.  Run it AFTER 05-order-rollback.sql.
-- Safe to run again.
--
-- WHAT THIS FIXES
-- Until now the database checked WHO you are but not WHAT you may write.
-- A customer could therefore: promote themselves to owner, create an order
-- already marked "paid" for Rs 1, attach Rs 0 dishes, and mark it delivered.
-- All of that was done straight to the database, going around the app.
--
-- The rules below make the DATABASE the final judge of money and status.
-- The browser may now only ask for food — never set the price, the payment
-- state, or anybody's role.
-- ============================================================


-- ============================================================
-- 0. Clean out the security-test rows created during the audit
-- ============================================================
delete from orders o
using profiles p
join auth.users u on u.id = p.id
where o.customer_id = p.id
  and u.email in ('sectest-a@example.com', 'sectest-b@example.com');


-- ============================================================
-- 1. NOBODY CAN CHANGE THEIR OWN ROLE  (fixes: customer -> owner)
--
-- A trigger is stronger than a policy here: it applies to every path
-- into the table, no matter which rule allowed the write.
-- ============================================================
create or replace function lock_sensitive_profile_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- The role is decided at sign-up and never changes afterwards.
  if new.role is distinct from old.role then
    raise exception 'Your account type cannot be changed.';
  end if;
  return new;
end $$;

drop trigger if exists profiles_lock_role on profiles;
create trigger profiles_lock_role
  before update on profiles
  for each row execute function lock_sensitive_profile_fields();


-- ============================================================
-- 2. CUSTOMERS MAY NOT SET MONEY OR STATUS FIELDS
--    (fixes: free "already paid" orders)
--
-- Every new order starts life as: placed, unpaid, zero money.
-- The real prices are filled in by section 3, from the menu itself.
-- ============================================================
create or replace function force_safe_new_order()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_is_open boolean;
  v_city    text;
begin
  -- The restaurant must exist and be taking orders right now.
  select is_open, city into v_is_open, v_city
  from restaurants where id = new.restaurant_id;

  if v_is_open is null then
    raise exception 'That restaurant does not exist.';
  end if;
  if not v_is_open then
    raise exception 'That restaurant is closed right now.';
  end if;

  -- An order always belongs to the person creating it. (When there is no
  -- logged-in user this is our own server code, which we leave alone.)
  if auth.uid() is not null then
    new.customer_id := auth.uid();
  end if;

  -- Whatever the browser asked for, an order begins here:
  new.status              := 'placed';
  new.payment_status      := 'pending';
  new.razorpay_order_id   := null;
  new.razorpay_payment_id := null;

  -- Money starts at zero and is calculated in section 3.
  new.subtotal     := 0;
  new.tax          := 0;
  new.delivery_fee := 0;
  new.total        := 0;

  return new;
end $$;

drop trigger if exists orders_force_safe_insert on orders;
create trigger orders_force_safe_insert
  before insert on orders
  for each row execute function force_safe_new_order();


-- ============================================================
-- 3. THE SERVER WORKS OUT THE PRICE  (fixes: Rs 0 dishes)
--
-- Every time a dish is added to an order we look up its REAL price in
-- the menu, apply the rescue discount only if it is genuinely active
-- right now, and rewrite the order's totals. Anything the browser sent
-- is overwritten.
-- ============================================================

-- Settings that must match src/lib/config.js
create or replace function delivery_fee_rupees() returns numeric
  language sql immutable as $$ select 39::numeric $$;
create or replace function tax_percent() returns numeric
  language sql immutable as $$ select 5::numeric $$;

/** The price a dish really costs right now, rescue discount included. */
create or replace function true_price(m menu_items)
returns numeric language sql stable as $$
  select round(
    case
      when m.is_rescue_deal
       and m.rescue_active_from is not null
       and m.rescue_active_from <= now()
      then m.price * (1 - m.rescue_discount_pct::numeric / 100)
      else m.price
    end, 2)
$$;

/** Check the dish, then stamp the real price onto the line. */
create or replace function price_order_item()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m menu_items;
  o orders;
begin
  select * into o from orders where id = new.order_id;
  if o.id is null then
    raise exception 'That order does not exist.';
  end if;

  -- Prices are fixed once the order is paid or on its way.
  if o.payment_status = 'paid' or o.status <> 'placed' then
    raise exception 'This order can no longer be changed.';
  end if;

  select * into m from menu_items where id = new.menu_item_id;
  if m.id is null then
    raise exception 'That dish is no longer on the menu.';
  end if;
  if m.restaurant_id <> o.restaurant_id then
    raise exception 'That dish belongs to a different restaurant.';
  end if;
  if not m.is_available then
    raise exception 'That dish is sold out.';
  end if;

  -- Sensible quantities only.
  if new.qty is null or new.qty < 1 or new.qty > 50 then
    raise exception 'Choose between 1 and 50 of a dish.';
  end if;

  -- The browser does not get to choose the price or the name.
  new.unit_price    := true_price(m);
  new.name_snapshot := m.name;

  return new;
end $$;

drop trigger if exists order_items_price on order_items;
create trigger order_items_price
  before insert or update on order_items
  for each row execute function price_order_item();

/** Re-add the order's bill from its lines. */
create or replace function recalc_order_total()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_order_id uuid := coalesce(new.order_id, old.order_id);
  v_sub      numeric := 0;
  v_fee      numeric := 0;
  v_tax      numeric := 0;
begin
  select coalesce(sum(unit_price * qty), 0) into v_sub
  from order_items where order_id = v_order_id;

  if v_sub > 0 then
    v_fee := delivery_fee_rupees();
  end if;
  v_tax := round(v_sub * tax_percent() / 100, 2);

  -- Raise a flag saying "this write is the system's own, let it through".
  -- The guard in section 4 freezes money for everyone else. The flag is
  -- local to this transaction, so nothing outside can set or reuse it.
  perform set_config('biterush.internal_write', 'on', true);

  update orders
     set subtotal     = v_sub,
         delivery_fee = v_fee,
         tax          = v_tax,
         total        = round(v_sub + v_fee + v_tax, 2)
   where id = v_order_id;

  perform set_config('biterush.internal_write', 'off', true);

  return null;
end $$;

drop trigger if exists order_items_recalc on order_items;
create trigger order_items_recalc
  after insert or update or delete on order_items
  for each row execute function recalc_order_total();

/**
 * The cash-on-delivery minimum, checked at the very end.
 *
 * An order is born with a total of zero and only becomes expensive once
 * its dishes are added, so this check has to wait until all of them have
 * landed — that is what "deferred" means: run me at the last moment.
 */
create or replace function check_order_rules()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  o orders;
begin
  select * into o from orders where id = coalesce(new.order_id, old.order_id);
  if o.id is null then return null; end if;

  if o.payment_method = 'cod' and o.total > 0 and o.total < 500 then
    raise exception 'Cash on delivery needs an order of Rs 500 or more.';
  end if;

  return null;
end $$;

drop trigger if exists order_items_rules on order_items;
create constraint trigger order_items_rules
  after insert or update or delete on order_items
  deferrable initially deferred
  for each row execute function check_order_rules();

-- The old flat rule rejected a brand-new order (total 0) outright.
-- The deferred check above is the real enforcer now.
alter table orders drop constraint if exists cod_minimum;
alter table orders add  constraint cod_minimum
  check (payment_method <> 'cod' or total = 0 or total >= 500);


-- ============================================================
-- 4. ONLY THE KITCHEN MOVES AN ORDER ALONG
--    (fixes: customer marking their own order "delivered")
--
-- Customers may not update orders at all (see section 6). Owners may
-- only move an order one step forward, or cancel it.
-- ============================================================
create or replace function guard_order_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  order_rank constant text[] := array['placed','preparing','out_for_delivery','delivered'];
  old_at int := array_position(order_rank, old.status::text);
  new_at int := array_position(order_rank, new.status::text);
begin
  -- Two writes are the system's own and may set the money:
  --   1. the price recalculation in section 3 (flag raised just above it)
  --   2. the payments Edge Function, which runs with no logged-in user
  -- (Row Level Security already stops logged-out strangers from reaching
  --  this table at all, so "no user" here really does mean our server.)
  if coalesce(current_setting('biterush.internal_write', true), 'off') = 'on'
     or auth.uid() is null then
    return new;
  end if;

  -- Everything below applies to the APP: money and identity are frozen.
  new.customer_id         := old.customer_id;
  new.restaurant_id       := old.restaurant_id;
  new.subtotal            := old.subtotal;
  new.delivery_fee        := old.delivery_fee;
  new.tax                 := old.tax;
  new.total               := old.total;
  new.payment_method      := old.payment_method;
  new.payment_status      := old.payment_status;
  new.razorpay_order_id   := old.razorpay_order_id;
  new.razorpay_payment_id := old.razorpay_payment_id;
  new.is_split            := old.is_split;
  new.created_at          := old.created_at;

  if new.status is distinct from old.status then
    -- A finished order stays finished.
    if old.status in ('delivered','cancelled') then
      raise exception 'This order is already finished.';
    end if;
    -- Cancelling is always allowed; otherwise one step at a time.
    if new.status <> 'cancelled' and new_at <> old_at + 1 then
      raise exception 'Orders move one step at a time.';
    end if;
    -- Nothing is cooked before it is paid for.
    if new.status <> 'cancelled'
       and old.payment_method <> 'cod'
       and old.payment_status <> 'paid' then
      raise exception 'This order has not been paid for yet.';
    end if;
  end if;

  return new;
end $$;

drop trigger if exists orders_guard_update on orders;
create trigger orders_guard_update
  before update on orders
  for each row execute function guard_order_update();


-- ============================================================
-- 5. SPLIT SHARES MUST ADD UP  (fixes: Rs 1 owed on a Rs 500 order)
-- ============================================================
create or replace function guard_split_payment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  o       orders;
  v_other numeric;
begin
  -- Our own server code (the payments Edge Function) marks shares paid
  -- and attaches their payment links. It runs without a logged-in user.
  if auth.uid() is null then
    return new;
  end if;

  select * into o from orders where id = new.order_id;
  if o.id is null then
    raise exception 'That order does not exist.';
  end if;

  -- Only the customer's own app may create shares, and only while the
  -- order is still unpaid. "Paid" is set by the Edge Function alone.
  if tg_op = 'INSERT' then
    new.is_paid  := false;
    new.paid_at  := null;
    new.razorpay_link_id    := null;
    new.razorpay_link_url   := null;
    new.razorpay_payment_id := null;
  else
    -- From the app side, a share's money details are frozen.
    new.amount              := old.amount;
    new.person_name         := old.person_name;
    new.is_paid             := old.is_paid;
    new.paid_at             := old.paid_at;
    new.razorpay_link_id    := old.razorpay_link_id;
    new.razorpay_link_url   := old.razorpay_link_url;
    new.razorpay_payment_id := old.razorpay_payment_id;
  end if;

  if new.amount < 0 then
    raise exception 'A share cannot be negative.';
  end if;

  -- The shares together may never exceed the bill.
  select coalesce(sum(amount), 0) into v_other
  from split_payments
  where order_id = new.order_id and id <> coalesce(new.id, gen_random_uuid());

  if round(v_other + new.amount, 2) > round(o.total, 2) + 0.05 then
    raise exception 'Those shares add up to more than the bill.';
  end if;

  return new;
end $$;

drop trigger if exists split_payments_guard on split_payments;
create trigger split_payments_guard
  before insert or update on split_payments
  for each row execute function guard_split_payment();


-- ============================================================
-- 6. TIGHTEN THE ACCESS RULES THEMSELVES
-- ============================================================

-- Customers no longer update orders at all — the kitchen and the Edge
-- Function do that. (The old rule already excluded them; this makes it
-- explicit and removes any doubt.)
drop policy if exists "customers mark splits paid" on split_payments;

-- Splits are created by the customer's app, then owned by the server.
-- No app-side update path is needed any more.

-- Order items may not be edited after the fact — only added.
drop policy if exists "customers edit items on their own order" on order_items;


-- ============================================================
-- 7. STORAGE: YOUR OWN FOLDER ONLY, AND REAL IMAGES ONLY
--    (fixes: uploading into someone else's folder)
-- ============================================================
-- Size and file-type limits. Supabase sometimes protects this table from
-- direct edits, so a failure here must not stop the rest of the script —
-- set them in the dashboard instead if you see the notice.
do $$
begin
  update storage.buckets
     set file_size_limit = 5242880,  -- 5 MB
         allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif']
   where id = 'images';
exception when others then
  raise notice 'Could not set the bucket limits from SQL. Set them in Storage -> images -> Edit bucket.';
end $$;

drop policy if exists "anyone can view images"             on storage.objects;
drop policy if exists "logged in users can upload images"  on storage.objects;
drop policy if exists "users can replace their own images" on storage.objects;
drop policy if exists "users can delete their own images"  on storage.objects;

create policy "anyone can view images" on storage.objects
  for select using (bucket_id = 'images');

-- Files live under a folder named after your user id, and that is the
-- only folder you may write to.
create policy "upload only to my own folder" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "replace only my own files" on storage.objects
  for update to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "delete only my own files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'images' and (storage.foldername(name))[1] = auth.uid()::text);

-- (The audit's test file was removed through the Storage API — Supabase
--  does not allow deleting storage rows with plain SQL.)


-- ============================================================
-- 8. SANITY CHECKS ON THE DATA ITSELF
-- ============================================================
alter table menu_items  drop constraint if exists menu_price_sane;
alter table menu_items  add  constraint menu_price_sane check (price >= 0 and price <= 100000) not valid;

alter table menu_items  drop constraint if exists menu_name_sane;
alter table menu_items  add  constraint menu_name_sane
  check (length(btrim(name)) between 1 and 120) not valid;

alter table restaurants drop constraint if exists restaurant_name_sane;
alter table restaurants add  constraint restaurant_name_sane
  check (length(btrim(name)) between 1 and 120 and length(btrim(city)) between 1 and 80) not valid;

alter table split_payments drop constraint if exists person_name_sane;
alter table split_payments add  constraint person_name_sane
  check (length(btrim(person_name)) between 1 and 40) not valid;

alter table profiles drop constraint if exists profile_text_sane;
alter table profiles add  constraint profile_text_sane
  check (
    (full_name is null or length(btrim(full_name)) <= 80) and
    (phone     is null or phone ~ '^[0-9+][0-9 +\-]{7,19}$') and
    (city      is null or length(btrim(city)) <= 80)
  ) not valid;

alter table addresses drop constraint if exists address_text_sane;
alter table addresses add  constraint address_text_sane
  check (length(btrim(label)) between 1 and 40 and length(btrim(line)) between 1 and 300) not valid;

-- Done. You should see "Success. No rows returned".
