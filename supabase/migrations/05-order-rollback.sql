

drop policy if exists "customers cancel their own unpaid orders" on orders;

create policy "customers cancel their own unpaid orders" on orders
  for delete to authenticated
  using (
    customer_id = auth.uid()
    and status = 'placed'
    and payment_status <> 'paid'
  );


