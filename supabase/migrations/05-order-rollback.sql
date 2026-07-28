-- ============================================================
-- REVERSE — let a customer undo their own unpaid order
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query ->
-- paste this whole file -> Run.
--
-- Run this AFTER 04-split-links.sql. Safe to run again.
--
-- Checkout rolls an order back when the customer closes the payment
-- window without paying. Until now the security rules quietly refused
-- that delete. This allows it — but ONLY for your own order, ONLY while
-- it is still freshly placed, and NEVER once it has been paid.
-- ============================================================

drop policy if exists "customers cancel their own unpaid orders" on orders;

create policy "customers cancel their own unpaid orders" on orders
  for delete to authenticated
  using (
    customer_id = auth.uid()
    and status = 'placed'
    and payment_status <> 'paid'
  );

-- Done. You should see "Success. No rows returned".
