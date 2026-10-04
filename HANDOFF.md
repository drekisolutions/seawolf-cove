# Seawolf Cove website: handoff

## Latest (2026-10-04)

- **Domain: seawolfcove.com is bought** (Vercel, 2026-10-04, $11.25 a year, auto-renew on, registrant Brea Moser). It is attached to the Vercel project; `www.seawolfcove.com` redirects (308) to the apex. `SITE_URL` is set to `https://seawolfcove.com` for production.
- **v2 is live.** The orca rebrand is on `main` and deployed at https://seawolfcove.com (also https://seawolf-cove.vercel.app).
- **Hero** now says both things: her own product line and custom work ("Made here. Made for you."), with Shop the products first and Request a quote second.
- **Google Analytics 4 is live.** The measurement ID is `G-3VJBD40M9M`, owned by dreki.solutions@gmail.com, in the account "Seawolf Cove", property "Seawolf Cove website". Every page loads the tag. The bag, checkout and quote form send `add_to_cart`, `begin_checkout` and `generate_lead`.
- **Privacy note** in every footer. It covers Stripe, order data, the quote form and the bag, and adds the Google Analytics and opt-out sentence only when `GA4_ID` is set.
- **Etsy sync (built, waiting on an Etsy API key).** `tools/etsy-sync.mjs` plus `.github/workflows/etsy-sync.yml` run every 3 hours (or by hand from GitHub > Actions > Etsy sync > Run workflow).
  - **New active listing:** becomes a product. It gets name, price, variation options and prices, description, photos (downloaded and resized) and category from the Etsy shop section. A new section becomes a new shop filter.
  - **Deactivated or sold-out listing:** hidden on the site. Its page stays up but says it isn't available, and checkout refuses it. It comes back automatically when the listing is active again.
  - **Never touched:** products already on the site, so hand-edited copy and prices stay. If Etsy's price differs, the run log reports it.
  - **Not imported:** custom-work listings (the Custom section), and listings whose variation prices can't be read. Both are listed in the run log.
  - **New products' copy:** taken straight from Etsy (first phrase of the title, opening paragraphs of the description). Tidy it in `data/products.json` any time; the sync won't overwrite it.
  - **To switch it on:** register an app at etsy.com/developers/register (personal access to read the shop is enough), then add `ETSY_API_KEY` (keystring) and `ETSY_SHARED_SECRET` as repository secrets in GitHub (Settings > Secrets and variables > Actions). Until then the workflow runs and skips with a notice.
  - **Offline test:** `node lab/make-etsy-fixture.mjs && node tools/etsy-sync.mjs --fixture lab/etsy-fixture.json --dry-run`.
- **Analytics only on the live site.** The GA4 tag now loads only on seawolfcove.com, www and seawolf-cove.vercel.app, so local previews and automated checks don't add fake visits. Test runs on 2026-10-03 and 2026-10-04 before this change sent some localhost page views; filter `hostname = localhost` in GA4 if they show up.
- **`lab/run/`** (harness screenshots) is no longer tracked. The files are still in git history on purpose; we chose not to rewrite it.
- **Business dashboard** for Brea lives beside this repo in `Clients/Seawolf Cove/dashboard/` (not a git repo). See its README.

- **GA4 access and dashboard:** Brea is an Administrator on the property (as seawolfcove@gmail.com). The dashboard reads GA4 through a service account (Google Cloud project "Seawolf Cove", Property ID 557244212); its key is only in `dashboard/data/store.json`.

**Still to do:**
1. Set the GA4 data stream URL to https://seawolfcove.com (GA4 -> Admin -> Data streams).
2. Once events appear, mark `generate_lead` and `begin_checkout` as key events in GA4.
3. Create the **info@seawolfcove.com** mailbox (the quote form and privacy note send there), and verify the domain in Resend for review emails.
4. The Stripe variables below are still not set on Vercel.


## v2: orca rebrand (2026-10-03, merged to `main` and live)

The whole site moved to the new brand kit (orca emblem, Abyss and Cove Teal palette, Big Shoulders Display, Public Sans and IBM Plex Mono). The home page was rebuilt around custom work: one job travels through the shop's five steps (share, quote, design, print, ship), with a work-order ticket as the navigation that gets stamped as you go.

- **Quote requests** go to **info@seawolfcove.com**. The form opens the visitor's email app with the request written out, so they can attach photos. Nothing is stored on the site. Make sure that mailbox exists and is checked.
- The **$10 project deposits** (Custom Design, Print My STL, Replacement Parts) still work through Stripe and sit under the form on the Custom page.
- **The printer in the hero prints.** `assets/v2/printing.mp4` (desktop) and `printing-p.mp4` (phones) play a 10-second print job inside the window's printer, then the finished part dissolves and the next job starts. It pauses when the hero is off screen and is skipped for reduced motion and data saver; the still photo shows instead.
- **New images** (Higgsfield): the night workbench, the bracket cutout and sketch sheet, the sketch, CAD and printed frames, and the orbit clip. The bracket is an illustration of the process, not a product for sale. Real Etsy photos are used for everything sold.
- **Deploying:** review at `npm run dev`, then push `main`. Vercel deploys on push.
- **Brand assets needed:** the kit's logo files are small (lockup 630px, emblem 240px) with a solid dark background. They are fine on the dark site, but a transparent or vector logo would be sharper.

Everything below describes v1 and still applies to checkout, products and hosting.


Prepared 2026-10-03 by Dreki Solutions.

## Where everything is

| What | Where |
|---|---|
| Live site | https://seawolfcove.com (also https://seawolf-cove.vercel.app) |
| Code (private) | https://github.com/drekisolutions/seawolf-cove |
| Hosting | Vercel project `seawolf-cove`, team `dreki-solutions-llc`. Every push to `main` deploys to production. |
| Local copy | `Clients/Seawolf Cove/scrollcraft/builds/seawolf-cove/` |
| Source of truth for products | `data/products.json` (prices in cents) |
| Original plan | `~/.claude/plans/use-the-brand-kit-prancy-marshmallow.md` |
| Creative brief | `BRIEF.md` |
| Setup and editing guide | `README.md` |

## What was built

- **Home page.** Scroll-driven descent from a Great Lakes sunset to the deep, built with scroll-craft:
  - a layered hero where the lake rises over the storage jars;
  - a self-drawing jar sketch;
  - a sideways rail of organization products;
  - a tilting grid of utility products;
  - the "Get close" macro push-in, with a print head tracing the layer lines and a cursor loupe on desktop;
  - the accessibility pair;
  - real Etsy reviews;
  - an underwater custom-print close.
- **Shop and products.** A shop page with category filters and sorting, plus 14 product pages with photos, options, specs, designer credits and structured data for search engines.
- **Supporting pages.** Custom prints, Our story, Shipping and returns FAQ, and Thank you.
- **Interaction.**
  - Header: calm water, compresses on scroll, water menu on mobile.
  - Cursor: custom dot and ring with View and Drag states.
  - Buttons: tide-fill, label roll and press effects.
  - "Printed by scroll": images print in stepped layers as they enter.
  - Bag: drawer with quantity controls.
- **Checkout.** Stripe Checkout through `api/checkout.js`. The server re-prices every line from `products.json`, so prices can't be tampered with in the browser. Custom work requires a project description at checkout.
- **Assets.**
  - 118 product images from the Etsy shop.
  - Generated with Higgsfield (atmosphere only, never products): sunset, hills, water and underwater plates, the macro clip, and product cutouts.

## Verified

- No dead scroll, the clip moves throughout, and no contrast failures, checked at desktop, phone (390px) and reduced motion. The hero headline measures 3.4:1, which is acceptable for large display type.
- All 20 pages load with no console errors and no broken images. Product pages have no sideways scroll on phones.
- Bag pricing and quantities work.
- The server rejects unknown products, bad options and quantities over 25, and ignores prices sent by the browser.
- In production, pages and assets return 200, build files and `server.mjs` are not public, and the checkout function runs.

**Not verified:** a real Stripe payment (no key yet), and real phones. Headless Chrome cannot reproduce iPhone video playback or touch scrolling.

## To do before taking orders

1. **Stripe.** Add `STRIPE_SECRET_KEY` in Vercel → Project → Settings → Environment Variables. Use a test key first, place a test order, then switch to the live key. Never commit it.
2. **`SITE_URL`.** Done: `https://seawolfcove.com` (production). Stripe uses it for the return links and product images.
3. **Shipping.** `STANDARD_SHIPPING_CENTS` defaults to a $5.00 placeholder. Brea needs to confirm the real rate. The pet piano riser and the three custom services ship free, matching Etsy.
4. **Sales tax.** Etsy collects Michigan sales tax today; on this site the shop is responsible. Set up Stripe Tax, then set `STRIPE_AUTOMATIC_TAX=true`.
5. **Bed bumper prices.** The price for each gap and pack size was inferred from Etsy's price ranges. Confirm `priceMatrix` in `products.json`.
6. **Designer licences.** Confirm that designs by danielbeaver, Jarda K 66 and Monosticule can be sold from an independent website, not only Etsy.
7. **Domain.** Done: `seawolfcove.com` bought and attached (see Latest).
8. **Stripe receipts and order emails.** Turn them on in the Stripe dashboard. Orders appear there; the site stores nothing.
9. **Assets from the owner.** A vector or high-resolution badge (the kit's file is 899px). Optionally real macro photos of layer lines.

## Left out on purpose

- The brand kit's "Breaching Orca Planter". It's a sample, not a real product.
- The Etsy custom-listing photo with "GLOCK" embossed on it.
- The magnetic tape-holder mount, which was sold out on Etsy.
- The plain color-swatch cards from every Etsy gallery.
- The 1-star key turner review. It stays on Etsy, and the product page explains the friction-fit design.
- No counters or statistics. The real numbers (11 sales, 4.0 from 4 reviews) are too small to feature.

## Making changes

- **Google Analytics:** `GA4_ID` at the top of `tools/build-pages.mjs` (currently `G-3VJBD40M9M`). After changing it, run `npm run pages`, commit, push. Every page gets the tag, and the bag, checkout and quote form send `add_to_cart`, `begin_checkout` and `generate_lead` events. With the ID empty, the site builds without analytics.
- **Products or prices:** edit `data/products.json`, run `npm run pages`, commit, push.
- **Home page copy:** edit `src/index.html`, run `npm run pages`.
- **Other page templates:** edit `tools/build-pages.mjs`.
- **New product photos:** add Etsy image refs to `products.json`, then run `npm run images`.
- **Local preview:** run `npm run dev` and open http://localhost:4600. Copy `.env.example` to `.env` with a test key to try checkout.
- **Re-checking the design after changes:**
  - `node ~/.claude/skills/scroll-craft/scripts/shoot.mjs --url http://localhost:4600 --out lab/shots` (add `--width 390 --height 844` or `--reduced-motion`);
  - `node lab/interact.mjs` for the bag, checkout, mobile menu and broken-image checks.
- **Do not edit** `scrollcraft.js` or `scrollcraft.css`. They are the engine. All custom behaviour lives in `js/` and `css/`.
