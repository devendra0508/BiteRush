# BiteRush 🍔

A full Swiggy-style food delivery app — login-first, city-aware, with real
online payments — plus three things the big apps don't do:

**Split Cart 💸** — assign each dish to a person; everyone gets their own
Razorpay payment link for exactly their share. The kitchen only sees the
order once the whole bill is in.
**Leftover Rescue 🌙** — restaurants discount unsold food late at night.
*Bachao khana, bachao paisa.*
**Reverse Order 🎯** — type your budget, it works backwards to the best
meal combos under it.

---

## Tech

- React (Vite) + Tailwind CSS + React Router
- Supabase — Postgres, Auth, Row Level Security, Realtime, Edge Functions, Storage
- Razorpay (test mode) via a Supabase Edge Function — the key secret never
  reaches the browser
- Leaflet + OpenStreetMap for maps; Nominatim for search & city lookup

---

## Setup

### 1. Install

```bash
npm install
```

### 2. Environment keys

```bash
cp .env.example .env
```

Fill in `.env`:

```
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
VITE_RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxxxx
```

Supabase values: dashboard → **Project Settings → API Keys**.
Razorpay Key ID: dashboard → **Test Mode** → **Account & Settings → API
Keys → Generate Test Key**. Only the Key **ID** goes here — it is public.
The Key **Secret** goes to Supabase in step 4.

### 3. Database

Supabase dashboard → **SQL Editor → New query**, run each file in
`supabase/migrations/` **in order**:

1. `01-schema.sql` — every table, security rule and the image bucket
2. `02-addresses.sql` — saved delivery addresses
3. `03-address-details.sql` — building / street / instructions fields
4. `04-split-links.sql` — Razorpay link columns for Split Cart
5. `05-order-rollback.sql` — lets checkout undo an unpaid order

Then: **Authentication → Sign In / Providers → Email → Confirm email →
OFF** (development only — lets you make test accounts without an inbox).

### 4. Payments (Edge Function)

```bash
supabase login
supabase link --project-ref your-project-id
supabase secrets set RAZORPAY_KEY_ID=rzp_test_xxx RAZORPAY_KEY_SECRET=your_secret
supabase functions deploy razorpay
```

The function creates Razorpay orders, verifies payment signatures, makes
per-person payment links for split orders, and auto-cancels orders whose
payment never arrives (15-minute window).

**Test card:** `4111 1111 1111 1111`, any future expiry, any CVV.
**Test UPI:** `success@razorpay`.

### 5. Demo data (two cities)

1. Run the app, sign up as `owner@test.com` — pick **"I'm a Restaurant
   Owner"**.
2. SQL Editor → run `supabase/seed.sql`.

That creates 4 restaurants — **2 in Bhopal, 2 in Indore** — with 22 dishes
and 4 rescue deals already live, so the city filter is visibly testable:
set your location to Bhopal and the Indore restaurants disappear.

### 6. Run

```bash
npm run dev
```

Open http://localhost:5173 — desktop gets a top-bar web layout, phones get
the bottom-tab app. To test on a phone, use the **Network** address the
command prints (same wifi).

---

## How it behaves

- **Login-first**: nothing is visible until you sign in. One account is
  either a customer or an owner, never both — enforced by route guards
  *and* Row Level Security.
- **City-aware**: the feed only shows restaurants in your city. Location
  comes from GPS, a map pin, a place search, or a saved address.
- **Payment-gated orders**: online orders reach the kitchen only after
  payment lands; unpaid ones cancel themselves after 15 minutes.
- **Live everything**: order status, the owner's queue and split-payment
  progress all update in real time via Supabase Realtime.

## Project structure

```
src/
├── lib/            Helpers: supabase, razorpay, geo, split maths, combos, money
├── context/        Shared state: Auth, Cart, Location (+ addresses), Owner
├── components/     UI: buttons, inputs, logo, maps, nav shells, cards
└── pages/
    ├── auth/       Login, Signup
    ├── consumer/   Home, restaurant, cart, checkout, tracking, rescue,
    │               budget, account, select-location, add-address
    └── owner/      Dashboard, restaurant setup, menu manager, order queue
supabase/
├── migrations/     01–05, run in order
├── functions/      razorpay/ — the payments Edge Function
└── seed.sql        Demo restaurants across two cities
```

Settings live in `src/lib/config.js` — delivery fee, tax rate and the
15-minute payment window. Cash on delivery is available on any amount.

## Database

| Table | Holds |
| --- | --- |
| `profiles` | Every user: role, name, phone, city, last location |
| `addresses` | Saved delivery addresses (Home / Work / …) |
| `restaurants` | Name, cuisine, **city**, map pin, rating, open/closed |
| `menu_items` | Dishes, prices, categories, rescue-deal settings |
| `orders` | Totals, status, payment method/status, Razorpay ids |
| `order_items` | Dishes inside an order, plus who each is assigned to |
| `split_payments` | Who owes what, their payment link, and whether it's paid |

Row Level Security on all of them: owners only touch their own restaurant,
menu and orders; customers only their own orders and addresses; menus are
readable by any logged-in user.

## Security

The database is the final judge of money and status: order prices are
recalculated from the real menu by database triggers, `payment_status` can
only be set by the payments Edge Function after Razorpay's signature is
verified, and account roles can never be changed after sign-up. Run the
migrations in order — `06-security-hardening.sql` is what enforces all of it.

### Known advisory (accepted, tracked)

`npm audit` reports **one** high-severity advisory in `react-router`:
[GHSA-qwww-vcr4-c8h2](https://github.com/advisories/GHSA-qwww-vcr4-c8h2) —
*RSC Mode CSRF Bypass*, affecting versions 7.12.0 – 8.2.0.

- **Not exploitable here.** It affects React Server Components with server
  actions. This app is a client-only SPA using `<BrowserRouter>` — no SSR,
  no RSC, no route actions.
- **No fix exists yet.** 7.18.1 is the latest published version and sits
  inside the affected range. Every version below 7.12.0 carries *worse*
  advisories, including remote code execution (7.11.0 and earlier).
- **Do not run `npm audit fix --force`** — it downgrades to 7.11.0 and makes
  things materially less safe.
- **Action:** upgrade to react-router-dom **8.3.0 or later** once released,
  then this entry can be deleted.

## Scripts

```bash
npm run dev      # start the dev server
npm run build    # production build
npm run lint     # oxlint
npm run preview  # preview the production build locally
```
