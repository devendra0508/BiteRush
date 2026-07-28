-- ============================================
-- Reverse — demo data
--
-- BEFORE RUNNING THIS: sign up inside the app as a restaurant owner using
-- the email  owner@test.com  (choose "I run a restaurant" on the signup screen).
-- This script attaches four demo restaurants to that account.
--
-- Safe to re-run: it clears the previous demo restaurants first.
-- ============================================

do $$
declare
  v_owner uuid;
  r_dosa    uuid;
  r_punjabi uuid;
  r_bowl    uuid;
  r_biryani uuid;
begin
  -- Find the owner account by email
  select p.id into v_owner
  from profiles p
  join auth.users u on u.id = p.id
  where u.email = 'owner@test.com'
  limit 1;

  if v_owner is null then
    raise exception
      'No account found for owner@test.com. Sign up in the app first (pick "I run a restaurant"), then run this file again.';
  end if;

  -- Make sure that account is flagged as an owner
  update profiles set role = 'owner' where id = v_owner;

  -- Clear any previous demo data so this file can be run again
  delete from restaurants where owner_id = v_owner;

  -- ---------------------------------------------------------------
  -- 1. Anna's Dosa Corner
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, address, lat, lng, image_url, is_open)
  values (
    v_owner,
    'Anna''s Dosa Corner',
    'Crisp dosas and filter coffee, made the Madras way since 1994.',
    '12 Gandhi Bazaar, Basavanagudi',
    12.9422, 77.5735,
    'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=800&q=80',
    true
  ) returning id into r_dosa;

  insert into menu_items (restaurant_id, name, description, price, category, image_url, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_dosa, 'Masala Dosa', 'Golden crisp dosa with spiced potato filling', 120, 'main',
     'https://images.unsplash.com/photo-1630383249896-424e482df921?w=600&q=80', true, false, null, null),
    (r_dosa, 'Ghee Podi Dosa', 'Dosa smothered in gunpowder chutney and ghee', 150, 'main',
     'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600&q=80', true, false, null, null),
    (r_dosa, 'Idli Sambar (3 pcs)', 'Steamed rice cakes with hot sambar', 80, 'main',
     'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600&q=80', true, true, 40, now() - interval '2 hours'),
    (r_dosa, 'Medu Vada', 'Crunchy lentil doughnuts, two pieces', 60, 'side',
     'https://images.unsplash.com/photo-1666190092159-3171cf0fbb12?w=600&q=80', true, false, null, null),
    (r_dosa, 'Coconut Chutney', 'Fresh ground, made this morning', 30, 'side',
     null, true, false, null, null),
    (r_dosa, 'Filter Coffee', 'Strong, frothy, served in a steel tumbler', 45, 'drink',
     'https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=600&q=80', true, false, null, null),
    (r_dosa, 'Rava Kesari', 'Warm semolina pudding with cashew and saffron', 70, 'dessert',
     null, true, true, 35, now() - interval '2 hours');

  -- ---------------------------------------------------------------
  -- 2. Punjabi Rasoi
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, address, lat, lng, image_url, is_open)
  values (
    v_owner,
    'Punjabi Rasoi',
    'Slow-cooked dal, tandoori breads and everything your nani would approve of.',
    '45 Model Town Road, Ludhiana',
    30.9010, 75.8573,
    'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=800&q=80',
    true
  ) returning id into r_punjabi;

  insert into menu_items (restaurant_id, name, description, price, category, image_url, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_punjabi, 'Dal Makhani', 'Black lentils simmered overnight with cream', 220, 'main',
     'https://images.unsplash.com/photo-1626500155537-8c1ba0b3f5b3?w=600&q=80', true, false, null, null),
    (r_punjabi, 'Paneer Butter Masala', 'Cottage cheese in a rich tomato gravy', 260, 'main',
     'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?w=600&q=80', true, false, null, null),
    (r_punjabi, 'Chole Bhature', 'Spiced chickpeas with two puffed bhature', 180, 'main',
     'https://images.unsplash.com/photo-1626132647523-66f5bf380027?w=600&q=80', true, true, 30, now() - interval '2 hours'),
    (r_punjabi, 'Butter Naan', 'Tandoor baked, brushed with butter', 50, 'side',
     'https://images.unsplash.com/photo-1697155406014-04dc649b0284?w=600&q=80', true, false, null, null),
    (r_punjabi, 'Jeera Rice', 'Basmati tossed with cumin', 90, 'side',
     null, true, false, null, null),
    (r_punjabi, 'Boondi Raita', 'Cooling yoghurt with crisp boondi', 60, 'side',
     null, true, true, 40, now() - interval '2 hours'),
    (r_punjabi, 'Sweet Lassi', 'Thick, chilled, topped with malai', 80, 'drink',
     'https://images.unsplash.com/photo-1626074353765-517a681e40be?w=600&q=80', true, false, null, null),
    (r_punjabi, 'Gulab Jamun (2 pcs)', 'Warm, syrupy, obligatory', 70, 'dessert',
     'https://images.unsplash.com/photo-1666190092159-3171cf0fbb12?w=600&q=80', true, false, null, null);

  -- ---------------------------------------------------------------
  -- 3. Bombay Bowl Co.
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, address, lat, lng, image_url, is_open)
  values (
    v_owner,
    'Bombay Bowl Co.',
    'Grain bowls, salads and cold-pressed juice. Light on the stomach, heavy on flavour.',
    '8 Carter Road, Bandra West',
    19.0607, 72.8262,
    'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800&q=80',
    true
  ) returning id into r_bowl;

  insert into menu_items (restaurant_id, name, description, price, category, image_url, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_bowl, 'Rajma Quinoa Bowl', 'Kidney beans, quinoa, avocado, mint yoghurt', 290, 'main',
     'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=600&q=80', true, false, null, null),
    (r_bowl, 'Paneer Tikka Bowl', 'Charred paneer over brown rice and greens', 310, 'main',
     'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?w=600&q=80', true, true, 25, now() - interval '2 hours'),
    (r_bowl, 'Chickpea Chaat Salad', 'Crunchy, tangy, generous with the chaat masala', 190, 'main',
     'https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600&q=80', true, false, null, null),
    (r_bowl, 'Sweet Potato Fries', 'Baked, not fried, with chipotle dip', 130, 'side',
     'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?w=600&q=80', true, false, null, null),
    (r_bowl, 'Garlic Edamame', 'Steamed and tossed in sea salt', 110, 'side',
     null, true, false, null, null),
    (r_bowl, 'Cold Pressed Orange', 'Nothing added, ever', 90, 'drink',
     'https://images.unsplash.com/photo-1613478223719-2ab802602423?w=600&q=80', true, false, null, null),
    (r_bowl, 'Nimbu Pudina Cooler', 'Lime, mint, a little rock salt', 70, 'drink',
     null, true, true, 30, now() - interval '2 hours'),
    (r_bowl, 'Dark Chocolate Mousse', 'Made with jaggery, not sugar', 140, 'dessert',
     null, true, false, null, null);

  -- ---------------------------------------------------------------
  -- 4. Midnight Biryani House  (currently closed — shows the closed state)
  -- ---------------------------------------------------------------
  insert into restaurants (owner_id, name, description, address, lat, lng, image_url, is_open)
  values (
    v_owner,
    'Midnight Biryani House',
    'Dum biryani cooked in sealed handis. Open late, closed early.',
    '22 Charminar Road, Hyderabad',
    17.3616, 78.4747,
    'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=800&q=80',
    false
  ) returning id into r_biryani;

  insert into menu_items (restaurant_id, name, description, price, category, image_url, is_available, is_rescue_deal, rescue_discount_pct, rescue_active_from) values
    (r_biryani, 'Hyderabadi Veg Biryani', 'Long grain rice, fried onion, saffron', 280, 'main',
     'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600&q=80', true, false, null, null),
    (r_biryani, 'Paneer Dum Biryani', 'Slow cooked with marinated paneer', 320, 'main',
     null, true, false, null, null),
    (r_biryani, 'Mirchi Ka Salan', 'Peanut and chilli gravy, the classic partner', 90, 'side',
     null, true, false, null, null),
    (r_biryani, 'Masala Chaas', 'Spiced buttermilk to cool it all down', 50, 'drink',
     null, true, false, null, null),
    (r_biryani, 'Double Ka Meetha', 'Bread pudding soaked in cardamom milk', 110, 'dessert',
     null, true, false, null, null);

  raise notice 'Demo data loaded: 4 restaurants and their menus.';
end $$;
