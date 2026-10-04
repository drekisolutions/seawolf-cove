# Seawolf Cove website

Static site plus one serverless function for Stripe Checkout.

## Run it locally

```bash
node tools/build-pages.mjs
node server.mjs
```

Open http://localhost:4600. Copy `.env.example` to `.env` and add a Stripe **test** secret key (`sk_test_...`) to try checkout. Without a key the bag works and checkout shows "Online checkout is being set up."

## How checkout works

- The bag lives in the shopper's browser (`localStorage`).
- `POST /api/checkout` receives `{ slug, options, qty }` per line. `lib/catalog.mjs` re-prices every line from `data/products.json`, so a tampered price in the browser is ignored.
- `lib/checkout.mjs` creates a Stripe Checkout Session (US shipping address, phone, promo codes, a required project description for custom work, an optional order note otherwise) and redirects to Stripe.
- Success returns to `success.html`; cancel returns to the shop with a note.
- Orders appear in the Stripe dashboard. Set up Stripe email receipts there.

## Before taking real orders (owner to confirm)

1. **Shipping rate.** `STANDARD_SHIPPING_CENTS` defaults to $5.00 and is a placeholder. Items marked free shipping on Etsy (pet piano riser and the three custom services) ship free.
2. **Sales tax.** On Etsy, Etsy collects Michigan sales tax. On your own site you are responsible. Configure Stripe Tax, then set `STRIPE_AUTOMATIC_TAX=true`.
3. **Bed bumper prices** per gap and pack size are inferred from Etsy's price ranges. Check `priceMatrix` in `data/products.json`.
4. **Designer licences.** Confirm each credited design (danielbeaver, Jarda K 66, Monosticule) may be sold from your own website, not just Etsy.
5. **Stock.** Every listed option is treated as available. Remove sold-out options (the magnetic tape holder mount was sold out on Etsy and is left off).
6. Swap the test key for a live key in the hosting environment, never in the code.

## Deploy (Vercel)

The project deploys as-is: static files plus `api/checkout.js`. Set `STRIPE_SECRET_KEY`, `SITE_URL` (your https domain), `STANDARD_SHIPPING_CENTS` and optionally `STRIPE_AUTOMATIC_TAX` in the project's environment variables. `.vercelignore` keeps build tools and raw assets out of the deployment.

## Etsy sync

New Etsy listings are added to the site automatically, and deactivated ones are hidden, by `tools/etsy-sync.mjs` running in GitHub Actions every 3 hours (`.github/workflows/etsy-sync.yml`). It needs `ETSY_API_KEY` and `ETSY_SHARED_SECRET` repository secrets. Run it locally with those set in the environment, add `--dry-run` to preview. See HANDOFF.md for the rules.

## Editing products

Edit `data/products.json` (prices are in cents), then run `node tools/build-pages.mjs`. New photos: add Etsy image refs and run `node tools/fetch-images.mjs`.

## Files

- `src/index.html`: home page source (built into `index.html`)
- `tools/build-pages.mjs`: generates every page, including the shared header, footer and the work-order quote form; edit templates here
- `css/site.css`: brand tokens (orca kit v1.0, Shipwright type), header, buttons, bag, shop, product pages, quote form
- `css/home.css`, `js/home.js`: the home page (work-order ticket and stamps, hero planes, the sketch-to-part morph and orbit clip, the close)
- `js/site.js`: header behaviour, mobile menu, and the quote form, which opens the visitor's email app addressed to info@seawolfcove.com
- `js/bag.js`, `js/shop.js`: bag and Stripe checkout, shop filters, product gallery
- `assets/brand/`: logos from the brand kit; `assets/v2/`: generated hero, morph frames and the orbit clip
- `scrollcraft.js`, `scrollcraft.css`: scroll engine (unmodified)
- `lab/pages-check.mjs`: checks every page and the bag, menu and quote form in headless Chrome
