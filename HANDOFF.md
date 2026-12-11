# Seawolf Cove website: handoff

## Latest (2026-12-10, late evening): privacy policy rewrite (branch `privacy-update-2026-12-10`, not merged)

The old policy didn't match what the site collects. Checked against the code (`lib/*.mjs`, `js/*.js`, `supabase/migrations/`, `lib/checkout.mjs`) and rewritten in `tools/build-pages.mjs`:
- Added what was missing: phone number (Stripe collects it and the webhook stores it), billing address and order note; quote name, optional phone, project notes and uploaded files; the optional email on the product-page review form (saved to the customer record, never shown); account sign-in (emailed one-time link, token kept in the browser); server logs (IP address, via the host).
- Named the services that handle data: Stripe, Supabase (records and private file storage), Vercel (hosting), Google (Analytics, and Google Fonts, which every page loads from Google so Google sees the visitor's IP), jsDelivr (the sign-in page loads supabase-js from it), shipping carriers and the postage service, and the email service.
- New sections: how long we keep it, security, children under 13, changes to the policy.
Decisions for the owner:
1. Retention is described in words, not numbers: orders for as long as taxes, accounting, support and the law need; quotes and files while the project is active and afterward for reorders until deletion is requested; reviews until removal is requested. Change it if the real practice differs.
2. Once Shippo is set up, name it in the "Who handles your information" list. Name the email provider (Resend or other) once chosen. The policy currently says "the service we use to buy postage" and "our email service".
3. Google Fonts and Analytics load for every visitor with no consent banner. Self-hosting the fonts would remove the Google Fonts disclosure. A cookie banner isn't required for a US-only shop by anything in this repo, but ask a lawyer if the shop ever ships outside the US.
4. Have the policy read by a lawyer along with the Terms.

## Earlier (2026-12-10, evening): site cleanup, shipping and terms drafts

Merged to `main` as pull request #3 on 2026-12-10 and live on seawolfcove.com. Run `npm run pages` after pulling; every page, the sitemap and robots.txt are rebuilt from `data/products.json` and `tools/build-pages.mjs`.

**Removed**
- **Pet Piano Riser**: product, page, sitemap entry and its photos. `/product/pet-piano-riser` redirects to `/shop` (temporary, like the other removed products).
- **The three $10 starter products** (Custom Design and Print, Print My STL File, Replacement Parts). The quote form and the quote approval page are now the only route for custom work. Their old URLs redirect to `/quote` with the matching project type pre-selected. Their photos stay in `assets/products/` because the home page, department pages and quote page still use them.
- Side effects: the shop shows 6 products, the Problem Solvers and Design & Prototyping filter chips disappear (they are built from the listed products), and the three department pages show their "Made to order" block with a quote button. The `custom` and `freeShipping` code paths in checkout are no longer used by any product but were left in place.

**Changed**
- "Leave a Review" is out of the header and the phone menu again (the footer link stays). The phone-menu breakpoint is still 1240 px; it was not changed back.
- Footer "Custom Orders" is now "Custom Creations", matching the header and the department page. Phone menu "Your account" is now "Your Account".
- Product photo thumbnails: the button label now includes the photo description ("Show photo 2: ..."). The thumbnail images keep an empty alt on purpose because the button carries the name. The hero stamp also keeps an empty alt: it is decoration.
- The build date (sitemap lastmod, "Last updated" on Privacy and Terms) now uses the Michigan date, not UTC.
- FAQ: new "How much does a custom project cost?", "How much is shipping, and how long does it take?" and "What if my order arrives damaged or isn't right?", and the returns answer now mentions custom pieces.
- Design & Prototyping: the line about printing customer STL files now links to the quote form.

**Shipping and Returns, Terms: drafts for the owner to read before they go live**
Shipping and Returns now says: US only; shipping calculated at checkout with the exact amount shown before paying (no rate, carrier or flat-rate claim, because the owner expects to move to USPS-calculated rates); a few business days to print and pack; 3 to 10 business days to arrive (the estimate in `lib/checkout.mjs`); changes or cancellations only before printing starts; returns steps and refund wording; custom orders can't be returned for a change of mind; damaged or wrong items are replaced or refunded and we pay the shipping.
Terms now adds: parts are made from the customer's photos and measurements with no fit guarantee; the right to decline projects; customer files stay theirs and are used only for the project; designs we create stay Seawolf Cove's and the customer owns the printed item; not medical devices and not for food contact, load-bearing or safety-critical use; magnet warning; "as is" warranty disclaimer; liability capped at the order amount; Michigan governing law; changes to terms.
Decisions for the owner, in order of importance:
1. Have the Terms (warranty, liability cap, Michigan law, "no safety-critical use") read by a lawyer. They are standard small-shop wording, not legal advice.
2. Checkout still charges one flat `STANDARD_SHIPPING_CENTS` rate (a $5 placeholder). The owner expects USPS-calculated rates; there is no Shippo or carrier-rate code in the repo yet, so that needs building once the Shippo account exists (rates API at checkout, passed to Stripe as the shipping option). The pages deliberately don't state an amount or a carrier.
3. Confirm "3 to 10 business days", "replace or refund and we pay shipping", "change or cancel only before printing starts", and "designs we create remain Seawolf Cove's".
4. Stripe receipts must be switched on for "you'll get an email" to be true. Customers can't use `/account` to find tracking until custom SMTP is set up in Supabase, so the pages don't promise tracking.
5. Canada: `SHIP_COUNTRIES` in `lib/checkout.mjs` is US only, and the pages say so.
Not touched: the Privacy page (it still doesn't name Shippo, Vercel, Supabase or the email provider, and gives no retention periods). Reviews can no longer be posted for the removed products' slugs (`/api/reviews` rejects unknown products).

**Checked:** build, JSON-LD, sitemap (18 URLs), every internal link and asset path, and every page served locally. The redirects in `vercel.json` can only be checked on a Vercel deployment.

## Earlier (2026-12-10): reviews now show on the site, "Leave a Review" in the menu

The first live test showed that a review from /leave-a-review (no product attached) appeared nowhere: product pages only list reviews for their own product and the home page only had the Etsy reviews. Fixed:

- **"Which item did you get?" dropdown** on /leave-a-review (optional; "Not listed, or more than one" is the default). It is built from the listed products, saved as the review's `product_slug`, and the review then shows on that product page. A link like `/leave-a-review?item=can-lid-cover` pre-selects an item (useful for package inserts or product-specific QR codes).
- **Home page** (`js/home-reviews.js`): the 3 newest approved reviews, with photos, appear in front of the Etsy reviews. It asks `GET /api/reviews?limit=3` (new `limit` option, 1 to 50, default 50). Nothing is added if there are none. All approved reviews are shown whatever the star rating; keep it that way (see the FTC note below). New approvals can take up to about 5 minutes to appear because the API answer is cached (60 s in the browser, 5 min at the CDN).
- **Menu:** "Leave a Review" is now the last link in the header and the phone menu (it was only in the footer). Six links need about 1220 px, so the phone-style menu button now takes over at 1240 px and narrower (it was 1080 px; the old five-link header already wrapped between 1081 and about 1200 px). Links no longer wrap (`white-space: nowrap`, padding 10 px).
- **FTC note:** approve or reject reviews on authenticity (fake, spam, unrelated), not on how positive they are. Hiding negative reviews is what the FTC's 2024 review rule targets, and the home page must not imply it shows all reviews.
- Checked locally against the stand-in Supabase (home page, product pages, dropdown, limit handling, HTML in a review shown as plain text, header at 1241 to 1920 px, menu button at 1240 and below, phone menu). Earlier review-page checks still pass. **Not checked on production** until deployed.

## Earlier (2026-12-09): Leave a Review page

New page at **/leave-a-review** (`leave-a-review.html`, built from `tools/build-pages.mjs`; linked in the footer; noindex, not in the sitemap). It collects a star rating, first name + last initial (shown as "Sarah M."), the review, and up to 4 optional photos. It is the place to send former Etsy customers.

- **Submissions** go through the existing `POST /api/reviews` (`lib/reviews.mjs`), saved as `pending`. Nothing is public until `status` is set to `approved` (Supabase Table Editor, `reviews`; dashboard Phase 4 will do this). No email is asked for. The honeypot and 2.5-second timing guard from the other forms apply.
- **Photos** are shrunk to a JPEG of at most 1600 px in the browser (`js/leave-review.js`), which also removes GPS data from them. They upload straight to a **private** `review-photos` bucket with one-time URLs. Only photos on *approved* reviews get a short-lived link (`GET /api/reviews`), and approved reviews with photos now show them on product pages too (`js/reviews.js`).
- **`supabase/migrations/0004_review_photos.sql` is applied** to the live `seawolf-cove` project (2026-12-10, through the Supabase connector). It added `reviews.photos` and the private `review-photos` bucket (5 MB per photo, JPEG/PNG/WebP, owner read only). Checked afterwards: column, private bucket and policies are in place. Before it was applied, reviews without photos worked and a review with photos got a polite "photos aren't switched on yet" message.
- To look at a pending review's photos: Supabase, Storage, `review-photos`, folder named with the review's id.
- **Fixed on the way:** the hidden file input (`.drop__input`) was stretched to the full window width by the `.field input` rule, which made `/quote` scroll sideways. Fixed in `css/site.css`.
- Privacy page has a new "Reviews" line. Please read it with the rest of the draft policies.
- Verified locally against a stand-in Supabase (not the real project): validation, pending-only, photo shrink and GPS removal, approved photos on product pages, the pre-migration and failed-upload cases, all pages load clean. **Not yet verified:** a real submission on production. After deploying, send one test review with a photo, approve it, check it shows, then delete the test row and its photo folder.
- Worth adding at the Vercel firewall: a rate limit on `POST /api/reviews` and `/api/quote`, since both hand out upload links.

## Earlier (2026-12-09): third-party designs removed

The shop is moving to its own designs, so the four products printed from other designers' work were taken out of `data/products.json`: Battery Crate (Jarda K 66), Under Desk Headphone Holder (danielbeaver), EasyKey Key Turner (Monosticule) and the 5 Slot Cable Organizer (a remix). The catalog now has 7 products plus the three custom services.

- Their pages, sitemap entries and the About page's "Credited designers" list are gone (the page build drops them). The Terms sentence about licensed designs now appears only when a product has a `credit`.
- Home page "Featured Creations" now shows Storage Jar, Mason Jar Lid Organizer, Can Lid Cover and Painter's Tape Holder (the `featured` flags). Change them in `products.json`.
- `vercel.json` sends the four old product URLs to `/shop` (temporary redirects), so old links and search results don't hit a dead page.
- The product photos under `assets/products/` for those four are still in the repo and still reachable by direct URL. Delete the folders (`battery-crate`, `headphone-holder`, `key-turner`, `cable-organizer`) if they should be gone too.
- Run `npm run pages` after any change to `products.json`, then commit and push `main`.

## Earlier (2026-11-18): online database, Phase 3

Backend is the Seawolf Cove **Supabase** project (`seawolf-cove`, ref `gkzhdrihqnfhfwltkowe`, org "Sea Wolf Cove", Free plan). Schema in `supabase/migrations/` (0001 tables, rules and the private `quote-files` bucket; 0002 links sign-ins to customers). Vercel has `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (production only, so preview deployments fall back to email).

- **Quote form** (`/api/quote`) saves the request and uploads files (up to 10, 50 MB each) straight to private Supabase Storage, not Vercel. If the database is unreachable it falls back to the email flow.
- **Quote approval** (`/approve?t=TOKEN`): the customer sees the price, approves or declines, and pays through Stripe once `STRIPE_SECRET_KEY` is set. Brea prices quotes by setting `status='quoted'`, `quoted_cents`, `shipping_cents`, `quote_message`, `lead_time` and `expires_at` (the dashboard will do this in Phase 4).
- **Customer accounts** (`/account`): email sign-in link, then the customer's own orders (with progress and tracking) and quotes. Row level security limits each customer to their own rows; Brea's notes on customers stay hidden.
- **Reviews** on every product page. New ones are saved as `pending`; set `status='approved'` to publish. `owner_reply` shows under a review.
- **Stripe webhook** (`/api/stripe-webhook`) records paid orders, with their items and a "paid" event, and links them to the quote.
- **Verified live (2026-11-18):** a test quote with a file, the approval page and approval, and a pending review. Test rows and the file were deleted afterwards. Quote numbers start at Q-1002, because the test used Q-1001.

**Still needed:**
1. **Custom SMTP in Supabase** (Authentication → Emails), for example Resend or Gmail SMTP. Supabase's built-in sender only emails members of the Supabase org, so customers won't get sign-in links until this is set.
2. **Stripe:** `STRIPE_SECRET_KEY`, plus a webhook endpoint `https://seawolfcove.com/api/stripe-webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Put its signing secret in `STRIPE_WEBHOOK_SECRET`.
3. **New-quote alerts to Brea** need an email provider (the same one as SMTP).
4. Phase 4: dashboard reskin to kit v2 with live Supabase data (quotes, pricing, orders, reviews) and its Etsy code removed.

## Earlier (2026-11-17): v3, built from the client's vision brief

The site was rebuilt from `SeaWolf_Cove_Website_Vision_and_Development_Brief.pdf` (in `Clients/Seawolf Cove/`) and brand kit v2 (`Clients/Seawolf Cove/brand-kit-v2/`).

- **Look:** warm cream, sand and driftwood with navy and teal, Fraunces and Figtree. Real product photos only. The dark orca v2 look and the scroll engine are retired.
- **Four departments**, as the brief asks: Home & Everyday, Custom Creations, Problem Solvers, Design & Prototyping. Each has its own page; the shop filters by them.
- **Home page** follows the brief section by section: hero ("A Little Creativity Goes a Long Way."), the four doors, Featured Creations with options and Add to Cart (set by `featured` in `products.json`), the quote band, Behind the Creations, Why SeaWolf Cove, real reviews, and the footer with every link the brief lists.
- **Quote page** collects every field in the brief (contact, project type, idea, what they can send, measurements, quantity, material, colour, date). Until the online database is built it opens the visitor's email app addressed to info@seawolfcove.com.
- **Etsy removed everywhere:** no links, no attribution, no sync. The flyer images were dropped from the custom products.
- **Clean URLs** (`/shop`, `/product/<slug>`), a sitemap with 26 URLs, robots.txt, Store, Product, Breadcrumb and FAQ structured data, Michigan local signals.
- **Next phases:** the online database (quotes with uploads, orders from Stripe, customer accounts with email sign-in links, quote approval, order status, product reviews), then the dashboard reskin and live sync.

**Needs Brea or the owner:**
1. Create the **info@seawolfcove.com** mailbox. The quote and contact pages depend on it.
2. Stripe key (below). Checkout says "being set up" until then.
3. Review the draft Shipping and Returns (30-day returns), Privacy and Terms pages.
4. Workshop and people photos for Behind the Creations and About, and a vector logo.

## Earlier (2026-10-04)

- **Domain: seawolfcove.com is bought** (Vercel, 2026-10-04, $11.25 a year, auto-renew on, registrant Brea Moser). It is attached to the Vercel project; `www.seawolfcove.com` redirects (308) to the apex. `SITE_URL` is set to `https://seawolfcove.com` for production.
- **v2 is live.** The orca rebrand is on `main` and deployed at https://seawolfcove.com (also https://seawolf-cove.vercel.app).
- **Hero** now says both things: her own product line and custom work ("Made here. Made for you."), with Shop the products first and Request a quote second.
- **Google Analytics 4 is live.** The measurement ID is `G-3VJBD40M9M`, owned by dreki.solutions@gmail.com, in the account "Seawolf Cove", property "Seawolf Cove website". Every page loads the tag. The bag, checkout and quote form send `add_to_cart`, `begin_checkout` and `generate_lead`.
- **Privacy note** in every footer. It covers Stripe, order data, the quote form and the bag, and adds the Google Analytics and opt-out sentence only when `GA4_ID` is set.
- **Etsy sync: removed on 2026-11-17** (client is leaving Etsy and the other marketplaces).
- **Analytics only on the live site.** The GA4 tag now loads only on seawolfcove.com, www and seawolf-cove.vercel.app, so local previews and automated checks don't add fake visits. Test runs on 2026-10-03 and 2026-10-04 before this change sent some localhost page views; filter `hostname = localhost` in GA4 if they show up.
- **`lab/run/`** (harness screenshots) is no longer tracked. The files are still in git history on purpose; we chose not to rewrite it.
- **Business dashboard** for Brea lives beside this repo in `Clients/Seawolf Cove/dashboard/` (not a git repo). See its README.

- **GA4 access and dashboard:** Brea is an Administrator on the property (as seawolfcove@gmail.com). The dashboard reads GA4 through a service account (Google Cloud project "Seawolf Cove", Property ID 557244212); its key is only in `dashboard/data/store.json`.

**Still to do:**
1. Set the GA4 data stream URL to https://seawolfcove.com (GA4 -> Admin -> Data streams).
2. Once events appear, mark `generate_lead` and `begin_checkout` as key events in GA4.
3. Create the **info@seawolfcove.com** mailbox (the quote form and privacy note send there), and verify the domain in Resend for review emails.
4. The Stripe variables below are still not set on Vercel.


## v2: orca rebrand (2026-10-03, replaced by v3)

The whole site moved to the new brand kit (orca emblem, Abyss and Cove Teal palette, Big Shoulders Display, Public Sans and IBM Plex Mono). The home page was rebuilt around custom work: one job travels through the shop's five steps (share, quote, design, print, ship), with a work-order ticket as the navigation that gets stamped as you go.

- **Quote requests** go to **info@seawolfcove.com**. The form opens the visitor's email app with the request written out, so they can attach photos. Nothing is stored on the site. Make sure that mailbox exists and is checked.
- The **$10 project deposits** (Custom Design, Print My STL, Replacement Parts) still work through Stripe and sit under the form on the Custom page.
- **The printer in the hero prints.** `assets/v2/printing.mp4` (desktop) and `printing-p.mp4` (phones) play a 10-second print job inside the window's printer, then the finished part dissolves and the next job starts. It pauses when the hero is off screen and is skipped for reduced motion and data saver; the still photo shows instead.
- **New images** (Higgsfield): the night workbench, the bracket cutout and sketch sheet, the sketch, CAD and printed frames, and the orbit clip. The bracket is an illustration of the process, not a product for sale. Real Etsy photos are used for everything sold.
- **Deploying:** review at `npm run dev`, then push `main`. Vercel deploys on push.
- **Brand assets needed:** the kit's logo files are small (lockup 630px, emblem 240px) with a solid dark background. They are fine on the dark site, but a transparent or vector logo would be sharper.

Everything below describes v1. Hosting and checkout still work this way; the page details are history.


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
8. **Stripe receipts and order emails.** Turn them on in the Stripe dashboard. Paid orders are also stored in Supabase through the webhook.
9. **Assets from the owner.** A vector or high-resolution badge (the kit's file is 899px). Optionally real macro photos of layer lines.

## Left out on purpose

- The brand kit's "Breaching Orca Planter". It's a sample, not a real product.
- The Etsy custom-listing photo with "GLOCK" embossed on it.
- The magnetic tape-holder mount, which was sold out on Etsy.
- The plain color-swatch cards from every Etsy gallery.
- The 1-star key turner review. It stays on Etsy, and the product page explains the friction-fit design.
- No counters or statistics. The real numbers (11 sales, 4.0 from 4 reviews) are too small to feature.

## Making changes

- **Google Analytics:** `GA4_ID` at the top of `tools/build-pages.mjs` (currently `G-3VJBD40M9M`). Every page gets the tag on the live hosts only; the cart, checkout and quote form send `add_to_cart`, `begin_checkout` and `generate_lead`.
- **Products, prices, featured items, reviews:** edit `data/products.json`, run `npm run pages`, commit, push.
- **Page copy and templates (home page included):** edit `tools/build-pages.mjs`, run `npm run pages`.
- **Colours and type:** `css/tokens.css` (brand kit v2). Components: `css/site.css`.
- **New product photos:** add `<n>.webp` and `<n>-s.webp` (small) under `assets/products/<slug>/` and list them in the product's `images` with alt text.
- **Local preview:** `npm run dev`, then http://localhost:4600.
