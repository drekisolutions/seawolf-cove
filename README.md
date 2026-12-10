# Seawolf Cove website

Static site generated from one product file, plus one serverless function for Stripe Checkout.

## Run it locally

```bash
npm run pages
npm run dev
```

Open http://localhost:4600. Copy `.env.example` to `.env` and add a Stripe **test** secret key (`sk_test_...`) to try checkout. Without a key the cart works and checkout shows "Online checkout is being set up."

## How it is built

- `data/products.json` is the single source of truth: shop details, the four departments (Home & Everyday, Custom Creations, Problem Solvers, Design & Prototyping), categories, products (prices in cents), featured items and reviews. The dashboard will edit this same data.
- `tools/build-pages.mjs` (`npm run pages`) writes every page from it: home, shop, 14 product pages, the three department pages, quote, about, contact, FAQ, the policy pages, success, `sitemap.xml` and `robots.txt`. Edit page templates here.
- URLs are clean (`/shop`, `/product/<slug>`); `vercel.json` sets `cleanUrls` and redirects the old `/custom` and `/story` pages.

## How checkout works

- The cart lives in the shopper's browser (`localStorage`, key `swc-bag-v1`).
- `POST /api/checkout` receives `{ slug, options, qty }` per line. `lib/catalog.mjs` re-prices every line from `data/products.json`, so a tampered price in the browser is ignored.
- `lib/checkout.mjs` creates a Stripe Checkout Session (US shipping address, phone, discount codes) and redirects to Stripe. Success returns to `/success`; cancel returns to `/shop`.

## Before taking real orders (owner to confirm)

1. **Shipping rate.** `STANDARD_SHIPPING_CENTS` defaults to a $5.00 placeholder.
2. **Sales tax.** Configure Stripe Tax, then set `STRIPE_AUTOMATIC_TAX=true`.
3. **Inferred prices.** Variant prices marked inferred in `products.json` (bed bumper `priceMatrix`) need confirming.
4. **Designer licences.** Done 2026-12-09: the four products printed from other designers' work were removed from the catalog. If a design by someone else is added later, check its commercial licence first, then set `credit` and `creditUrl` on the product (the About page and Terms add the credit wording automatically).
5. **Policies.** Shipping and Returns, Privacy and Terms are drafts for Brea to review.
6. Add the live key in the hosting environment, never in the code.

## Deploy (Vercel)

Push `main`; Vercel deploys it. Environment variables: `STRIPE_SECRET_KEY`, `SITE_URL` (https://seawolfcove.com), `STANDARD_SHIPPING_CENTS`, optionally `STRIPE_AUTOMATIC_TAX`.

## Files

- `css/tokens.css`: brand kit v2 tokens (warm cream, navy, teal, driftwood; Fraunces, Figtree, IBM Plex Mono). Change colours here first.
- `css/site.css`: every component: header, hero, department cards, product cards, forms, cart drawer, footer.
- `js/site.js`: header, mobile menu, reveal on scroll, and the quote form (opens the visitor's email app addressed to info@seawolfcove.com until the online database is connected).
- `js/bag.js`, `js/shop.js`: cart and checkout, shop filters, featured quick-add, product gallery.
- `assets/brand/v3/`: logos from brand kit v2. `assets/products/<slug>/`: real product photos.
- `scrollcraft.js`, `scrollcraft.css`: the old scroll engine, no longer linked.
