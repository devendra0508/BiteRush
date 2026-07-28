-- ============================================================
-- REVERSE — Split Cart payments through Razorpay
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query ->
-- paste this whole file -> Run.
--
-- Run this AFTER 03-address-details.sql. Safe to run again.
--
-- Each person in a split order now gets their own Razorpay payment link.
-- These columns remember which link belongs to whom, so the app can ask
-- Razorpay "has this one been paid yet?" instead of anyone tapping a toggle.
-- ============================================================

alter table split_payments add column if not exists razorpay_link_id     text;
alter table split_payments add column if not exists razorpay_link_url    text;
alter table split_payments add column if not exists razorpay_payment_id  text;

-- Done. You should see "Success. No rows returned".
