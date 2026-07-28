-- ============================================================
-- BITE-RUSH — demo data: four restaurants across TWO cities,
-- so the city filter is visibly doing its job.
--
--   Bhopal : Anna's Dosa Corner, Punjabi Tadka  (with rescue deals LIVE)
--   Indore : Biryani Bagh, The Bowl Company     (one rescue deal LIVE)
--
-- BEFORE RUNNING THIS: sign up inside the app as a restaurant owner with
-- the email  owner@test.com  ("I'm a Restaurant Owner" on the sign-up
-- screen). This script attaches all four restaurants to that account.
--
-- HOW TO RUN: Supabase dashboard -> SQL Editor -> New query -> paste ->
-- Run. Safe to re-run: it clears the previous demo restaurants first.
--
-- Rescue deals are seeded ALREADY LIVE (they "started" an hour ago), so
-- the Rescue screen has something to show the moment you open it.
-- ============================================================

do $$
declare
  v_owner   uuid;
  r_dosa    uuid;
  r_punjabi uuid;
  r_biryani uuid;
  r_bowl    uuid;
begin
  -- Find the owner account by email
  select p.id into v_owner
  from profiles p
  join auth.users u on u.id = p.id
  where u.email = 'owner@test.com'
  limit 1;

  if v_owner is null then
    raise exception
      'No account found for owner@test.com. Sign up in the app first (pick "I''m a Restaurant Owner"), then run this file again.';
  end if;

  -- Make sure that account is flagged as an owner
  update profiles set role = 'owner' where id = v_owner;

  -- Clear any previous demo data so this file can be run again
  delete from restaurants where owner_id = v_owner;

  -- ---------------------------------------------------------------
  -- BHOPAL 1 · Anna's Dosa Corner (South Indian)
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, cuisine, address, city, lat, lng, rating, image_url, is_open)
  values (
    v_owner,
    'Anna''s Dosa Corner',
    'Crispy dosas and strong filter coffee, made the Madras way since 1998.',
    'South Indian',
    '12 MP Nagar Zone 1',
    'Bhopal', 23.2332, 77.4343, 4.5,
    'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=800&q=60',
    true
  )
  returning id into r_dosa;

  insert into menu_items (restaurant_id, name, description, price, category, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_dosa, 'Masala Dosa',        'Crisp rice crepe, spiced potato, chutney and sambar.', 120, 'main',    true, false, null, null),
    (r_dosa, 'Mysore Masala Dosa', 'The fiery red-chutney cousin of the classic.',         140, 'main',    true, false, null, null),
    (r_dosa, 'Idli Sambar (4)',    'Steamed and soft, drowning in hot sambar.',             80, 'main',    true, true,  40,  now() - interval '1 hour'),
    (r_dosa, 'Medu Vada (2)',      'Crunchy outside, cloud inside.',                        60, 'side',    true, false, null, null),
    (r_dosa, 'Filter Coffee',      'Frothy, strong, in a steel tumbler.',                   45, 'drink',   true, false, null, null),
    (r_dosa, 'Kesari Bath',        'Warm saffron semolina sweet.',                          70, 'dessert', true, true,  30,  now() - interval '1 hour');

  -- ---------------------------------------------------------------
  -- BHOPAL 2 · Punjabi Tadka (North Indian)
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, cuisine, address, city, lat, lng, rating, image_url, is_open)
  values (
    v_owner,
    'Punjabi Tadka',
    'Butter-heavy Punjabi comfort food. Rotis straight off the tandoor.',
    'North Indian',
    '45 Kolar Road, Lalita Nagar',
    'Bhopal', 23.1793, 77.4220, 4.2,
    'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=800&q=60',
    true
  )
  returning id into r_punjabi;

  insert into menu_items (restaurant_id, name, description, price, category, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_punjabi, 'Butter Paneer with Kulcha (3 pc)', 'The house special — rich, smoky, unmissable.', 125, 'main',    true, false, null, null),
    (r_punjabi, 'Dal Makhani',                      'Simmered overnight on a slow flame.',          160, 'main',    true, true,  35,  now() - interval '1 hour'),
    (r_punjabi, 'Chole Bhature',                    'Two fluffy bhature with spicy chole.',         130, 'main',    true, false, null, null),
    (r_punjabi, 'Tandoori Roti (2)',                'Charred just right.',                           30, 'side',    true, false, null, null),
    (r_punjabi, 'Sweet Lassi',                      'Thick enough to stand a spoon in.',             70, 'drink',   true, false, null, null),
    (r_punjabi, 'Gulab Jamun (2)',                  'Warm, syrupy, dangerous.',                      60, 'dessert', true, false, null, null);

  -- ---------------------------------------------------------------
  -- INDORE 1 · Biryani Bagh (Hyderabadi)
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, cuisine, address, city, lat, lng, rating, image_url, is_open)
  values (
    v_owner,
    'Biryani Bagh',
    'Dum biryani sealed the Hyderabadi way. Lift the lid, smell the saffron.',
    'Hyderabadi',
    '8 Sudama Nagar',
    'Indore', 22.7000, 75.8400, 4.6,
    'https://images.unsplash.com/photo-1563379091339-03246963d96a?w=800&q=60',
    true
  )
  returning id into r_biryani;

  insert into menu_items (restaurant_id, name, description, price, category, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_biryani, 'Veg Dum Biryani',     'Layered rice, saffron, fried onions, served with raita.', 180, 'main',    true, true,  45,  now() - interval '1 hour'),
    (r_biryani, 'Paneer 65 Biryani',   'The spicy one. Not for the faint-hearted.',               220, 'main',    true, false, null, null),
    (r_biryani, 'Mirchi ka Salan',     'The proper accompaniment.',                                60, 'side',    true, false, null, null),
    (r_biryani, 'Double ka Meetha',    'Hyderabadi bread pudding.',                                90, 'dessert', true, false, null, null),
    (r_biryani, 'Salted Chaas',        'Cooling buttermilk.',                                      40, 'drink',   true, false, null, null);

  -- ---------------------------------------------------------------
  -- INDORE 2 · The Bowl Company (Continental)
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, cuisine, address, city, lat, lng, rating, image_url, is_open)
  values (
    v_owner,
    'The Bowl Company',
    'One-bowl meals: grain, greens, sauce, crunch. Fast and filling.',
    'Continental',
    '21 New Palasia',
    'Indore', 22.7245, 75.8840, 4.0,
    'https://images.unsplash.com/photo-1512058564366-18510be2db19?w=800&q=60',
    true
  )
  returning id into r_bowl;

  insert into menu_items (restaurant_id, name, description, price, category, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_bowl, 'Peri Peri Paneer Bowl', 'Rice, charred paneer, peri peri drizzle.',   190, 'main',    true, false, null, null),
    (r_bowl, 'Mexican Burrito Bowl',  'Beans, corn salsa, sour cream, nachos.',     210, 'main',    true, false, null, null),
    (r_bowl, 'Garlic Bread (4)',      'With the good butter.',                       90, 'side',    true, false, null, null),
    (r_bowl, 'Iced Lemon Tea',        'Brewed, not from powder.',                    80, 'drink',   true, false, null, null),
    (r_bowl, 'Choco Lava Cake',       'Cut it open, watch it flow.',                110, 'dessert', true, false, null, null);

  raise notice 'Done: 4 restaurants (2 Bhopal, 2 Indore), 22 dishes, 4 rescue deals live.';
end $$;
