alter table split_payments add column if not exists razorpay_link_id     text;
alter table split_payments add column if not exists razorpay_link_url    text;
alter table split_payments add column if not exists razorpay_payment_id  text;
