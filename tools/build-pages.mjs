// Builds every page of seawolfcove.com from data/products.json.
//   node tools/build-pages.mjs        (or: npm run pages)
// Output: index.html, shop.html, product/<slug>.html, the department pages,
// quote, about, contact, faq, shipping-returns, privacy, terms, success,
// sitemap.xml and robots.txt. Edit the templates here, never the generated files.
// Design: brand kit v2 (css/tokens.css + css/site.css). Direction: the client's
// "Website Vision & Development Direction" brief.
import { readFile, writeFile, mkdir, readdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(await readFile(path.join(root, "data/products.json"), "utf8"));
const SITE = "https://seawolfcove.com";
const EMAIL = data.shop.email;
// Today's date in the shop's time zone (not UTC), so an evening build isn't stamped with tomorrow's date.
const TODAY = new Date().toLocaleDateString("en-CA", { timeZone: "America/Detroit" });
const longDate = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });

// Google Analytics 4 measurement ID. Leave empty to build without analytics.
const GA4_ID = "G-3VJBD40M9M";
// Public Supabase settings for the account page. The publishable key is meant to be in the
// browser; row level security limits it to each customer's own records.
const SUPABASE_URL = "https://gkzhdrihqnfhfwltkowe.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_uFL6Vi0qnSTSMBn0TI5Yug_DTmVz-2P";
if (GA4_ID && !/^G-[A-Z0-9]+$/.test(GA4_ID)) throw new Error(`GA4_ID "${GA4_ID}" doesn't look like a measurement ID`);
// Only the live site reports; local previews and automated checks never load the tag.
const ga4 = GA4_ID ? `<script>if(/(^|\\.)seawolfcove\\.com$|^seawolf-cove\\.vercel\\.app$/.test(location.hostname)){var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=${GA4_ID}";document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};gtag("js",new Date());gtag("config","${GA4_ID}");}</script>\n` : "";

const money = (c) => "$" + (c / 100).toFixed(2);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const listed = data.products.filter((p) => !p.hidden);
const cat = (id) => data.categories.find((c) => c.id === id) || { id, name: id, dept: "home" };
const deptOf = (p) => p.dept || cat(p.category).dept || "home";
const dept = (id) => data.departments.find((d) => d.id === id);
const img = (p, n = 1, small = true) => `/assets/products/${p.slug}/${n}${small ? "-s" : ""}.webp`;

function priceRange(p) {
  const vals = [];
  if (p.basePrice) vals.push(p.basePrice);
  for (const o of p.options) for (const v of o.values) if (typeof v.price === "number") vals.push(v.price);
  if (p.priceMatrix) for (const [k, v] of Object.entries(p.priceMatrix)) if (!k.startsWith("_")) vals.push(v);
  return { min: Math.min(...vals), max: Math.max(...vals) };
}
const fromLabel = (p) => { const r = priceRange(p); return r.min === r.max ? money(r.min) : "From " + money(r.min); };

/* ------------------------------------------------------------- icons -- */
const svg = (d, w = 1.8) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>'),
  upload: svg('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'),
  cart: svg('<path d="M3 4h2l2.2 11h10.6L20 7H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>'),
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>', 2),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>', 2),
  arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 2),
  pin: svg('<path d="M12 21s-7-6.1-7-11.5a7 7 0 0 1 14 0C19 14.9 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  wrench: svg('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3.5 17.3a1.8 1.8 0 0 0 2.6 2.6l5.8-5.8a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.4-.4-2.4 2.6-2.6Z"/>'),
  bulb: svg('<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.6 10.8c.7.5 1.1 1.3 1.1 2.2h5c0-.9.4-1.7 1.1-2.2A6 6 0 0 0 12 3Z"/>'),
  chat: svg('<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12Z"/><path d="M8.5 11h.01M12 11h.01M15.5 11h.01"/>', 2.2),
  path: svg('<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M7 18h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6"/>'),
  layers: svg('<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>'),
  truck: svg('<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="18" r="1.6"/><circle cx="17.5" cy="18" r="1.6"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  heart: svg('<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', 2),
  mail: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>'),
};
const wave = `<svg class="wave" viewBox="0 0 120 14" fill="none" aria-hidden="true"><path d="M2 7c9.5 0 9.5-5 19-5s9.5 10 19 10 9.5-10 19-10 9.5 10 19 10 9.5-10 19-10 9.5 5 19 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
const btn = (label, href, cls = "") => `<a class="btn ${cls}" href="${href}">${label}</a>`;

/* -------------------------------------------------------------- head -- */
const ldStore = {
  "@context": "https://schema.org", "@type": "Store", "@id": `${SITE}/#store`, name: "Seawolf Cove",
  slogan: data.shop.tagline, url: SITE, email: EMAIL, logo: `${SITE}/assets/brand/v3/badge.png`, image: `${SITE}/assets/products/storage-jars/1.webp`,
  description: "Custom 3D printing studio in Adrian, Michigan: home and everyday products, personalized creations, replacement parts and problem solvers, CAD design and prototyping.",
  address: { "@type": "PostalAddress", addressLocality: "Adrian", addressRegion: "MI", addressCountry: "US" },
  areaServed: [{ "@type": "State", name: "Michigan" }, { "@type": "Country", name: "United States" }],
  knowsAbout: ["3D printing", "custom 3D printing", "replacement parts", "CAD design", "prototyping", "personalized gifts"],
};
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

function head({ title, description, url, og = "/assets/products/storage-jars/1.webp", jsonld = [], noindex = false }) {
  const full = title.includes("Seawolf Cove") ? title : `${title} | Seawolf Cove`;
  return `<!doctype html>
<html lang="en" data-root="/">
<head>
<meta charset="utf-8">
${ga4}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(full)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${url}">
${noindex ? '<meta name="robots" content="noindex">\n' : ""}<meta property="og:type" content="website">
<meta property="og:site_name" content="Seawolf Cove">
<meta property="og:title" content="${esc(full)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${SITE}${url}">
<meta property="og:image" content="${SITE}${og}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#F6EFE3">
<link rel="icon" href="/assets/favicon.png">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght,SOFT@0,9..144,400..700,100;1,9..144,400..700,100&family=Figtree:wght@400..700&family=IBM+Plex+Mono:wght@500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/css/tokens.css">
<link rel="stylesheet" href="/css/site.css">
<script>document.documentElement.classList.add("js")</script>
${[ldStore, ...jsonld].map(ld).join("\n")}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>`;
}

const NAV = [
  ["/shop", "Shop", "shop"],
  ["/custom-creations", "Custom Creations", "custom"],
  ["/problem-solvers", "Problem Solvers", "solve"],
  ["/design-prototyping", "Design &amp; Prototyping", "proto"],
  ["/about", "About", "about"],
];
function nav(current) {
  return `
<header class="bar">
  <div class="wrap bar__in">
    <a class="bar__brand" href="/" aria-label="Seawolf Cove home"><img src="/assets/brand/v3/lockup-light.webp" alt="Seawolf Cove" width="640" height="203"></a>
    <nav aria-label="Main"><ul class="bar__links">
      ${NAV.map(([h, l, k]) => `<li><a href="${h}"${current === k ? ' aria-current="page"' : ""}>${l}</a></li>`).join("\n      ")}
    </ul></nav>
    <div class="bar__tools">
      ${btn("Request a quote", "/quote", "btn--sm bar__cta")}
      <a class="icon-btn" href="/account" aria-label="Your account">${I.user}</a>
      <button class="icon-btn" type="button" data-bag-open aria-label="Open cart">${I.cart}<span class="bag-count" data-n="0">0</span></button>
      <button class="icon-btn bar__menu" type="button" aria-expanded="false" aria-controls="sheet" aria-label="Open menu">${I.menu}</button>
    </div>
  </div>
</header>
<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="Menu">
  <div class="sheet__top"><img src="/assets/brand/v3/lockup-light.webp" alt="Seawolf Cove" width="640" height="203"><button class="icon-btn sheet__close" type="button" aria-label="Close menu">${I.close}</button></div>
  <ul>
    ${NAV.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join("\n    ")}
    <li><a href="/contact">Contact</a></li>
    <li><a href="/faq">FAQ</a></li>
    <li><a href="/account">Your Account</a></li>
  </ul>
  ${btn("Request a custom quote", "/quote", "btn--block")}
  <p class="sheet__small">${esc(data.shop.tagline)} Made in ${esc(data.shop.town)}.</p>
</div>`;
}

const bag = () => `
<div class="bag" aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="bag-title">
  <div class="bag__scrim"></div>
  <div class="bag__panel">
    <div class="bag__head"><h2 id="bag-title">Your cart</h2><button class="icon-btn" type="button" data-bag-close aria-label="Close cart">${I.close}</button></div>
    <ul class="bag__list"></ul>
    <div class="bag__foot">
      <div class="bag__total"><span>Subtotal</span><span data-bag-total>$0.00</span></div>
      <p class="bag__fine">Shipping, tax and any discount code are added at checkout. Payment is handled securely by Stripe.</p>
      <p class="bag__error" role="alert"></p>
      <button class="btn" type="button" data-checkout><span class="btn__roll"><span>Checkout</span></span></button>
    </div>
  </div>
</div>`;

function foot() {
  const col = (title, links) => `<div><h2>${title}</h2><ul>${links.map(([h, l]) => `<li><a href="${h}">${l}</a></li>`).join("")}</ul></div>`;
  return `
<footer class="foot">
  <div class="wrap">
    <div class="foot__top">
      <div class="foot__brand">
        <img src="/assets/brand/v3/lockup-dark.webp" alt="Seawolf Cove" width="640" height="203" loading="lazy">
        <p class="foot__tag">${esc(data.shop.tagline)}</p>
        <p>Everyday creations, custom pieces, problem solvers and prototypes, designed and 3D printed in ${esc(data.shop.town)}.</p>
        <p><a href="mailto:${EMAIL}">${EMAIL}</a></p>
      </div>
      <div class="foot__cols">
        ${col("Shop", [["/shop", "Shop"], ["/custom-creations", "Custom Creations"], ["/problem-solvers", "Problem Solvers"], ["/design-prototyping", "Design &amp; Prototyping"]])}
        ${col("Seawolf Cove", [["/about", "About Us"], ["/contact", "Contact"], ["/quote", "Request a Quote"], ["/leave-a-review", "Leave a Review"], ["/faq", "FAQ"], ["/account", "Your Account"]])}
        ${col("Policies", [["/shipping-returns", "Shipping and Returns"], ["/privacy", "Privacy Policy"], ["/terms", "Terms and Conditions"]])}
      </div>
    </div>
    <div class="foot__base"><span>&copy; ${new Date().getFullYear()} Seawolf Cove. Made in Michigan.</span><span>Secure checkout by Stripe</span></div>
  </div>
</footer>`;
}

const scripts = (extra = "") => `
<script src="/js/bag.js"></script>
<script src="/js/site.js"></script>
${extra}
</body>
</html>
`;

function page({ url, title, description, key = "", body, og, jsonld, noindex, shop = false, extra = "" }) {
  return `${head({ title, description, url, og, jsonld, noindex })}
${nav(key)}
<main id="main">
${body}
</main>
${bag()}
${foot()}
${scripts((shop ? '<script src="/js/shop.js"></script>' : "") + extra)}`;
}

/* ------------------------------------------------------------- cards -- */
function card(p, i = 0) {
  const c = cat(p.category);
  return `<a class="card" href="/product/${p.slug}" data-cat="${p.category}" data-dept="${deptOf(p)}" data-price="${priceRange(p).min}" data-order="${i}">
      <div class="card__img"><span class="tag">${esc(c.name)}</span>
        <img src="${img(p)}" alt="${esc(p.alts[0] || p.name)}" width="640" height="640" loading="lazy">
        ${p.images[1] ? `<img src="${img(p, 2)}" alt="" width="640" height="640" loading="lazy">` : ""}
      </div>
      <div class="card__body"><div class="card__row"><h3>${esc(p.name)}</h3><span class="price">${fromLabel(p)}</span></div><p>${esc(p.fixes)}</p></div>
    </a>`;
}

/* Featured: buyable straight from the home page. Which products show is the
   "featured" flag in data/products.json, so the dashboard can change it. */
function featCard(p) {
  const opts = p.options.map((o) => `<label>${esc(o.label)}<select class="select" name="${esc(o.key)}">${o.values.map((v) => `<option value="${esc(v.value)}">${esc(v.value)}${typeof v.price === "number" && o.values.some((x) => x.price !== v.price) ? ` (${money(v.price)})` : ""}</option>`).join("")}</select></label>`).join("");
  return `<article class="feat" data-quick="${p.slug}" data-reveal>
      <a class="feat__img" href="/product/${p.slug}" tabindex="-1" aria-hidden="true"><img src="${img(p)}" alt="" width="640" height="640" loading="lazy"></a>
      <div class="feat__body">
        <div class="card__row"><h3><a href="/product/${p.slug}">${esc(p.name)}</a></h3><span class="price" data-price data-from="${fromLabel(p)}">${fromLabel(p)}</span></div>
        <p>${esc(p.fixes)}</p>
        <div class="feat__opts">${opts}<button class="btn btn--sm btn--block" type="button" data-quick-add>Add to cart</button></div>
        <p class="feat__msg" role="status"></p>
      </div>
    </article>`;
}

function reviews(limit = 3) {
  const fmt = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return data.reviews.filter((r) => r.stars >= 4).slice(0, limit).map((r) => {
    const p = data.products.find((x) => x.slug === r.product);
    return `<figure class="review" data-reveal>
      <div class="stars" role="img" aria-label="${r.stars} out of 5 stars">${"★".repeat(r.stars)}</div>
      <blockquote>${esc(r.text.trim().replace(/([^.!?])$/, "$1."))}</blockquote>
      <figcaption>${esc(r.name)}, ${fmt(r.date)}${p ? ` · <a href="/product/${p.slug}">${esc(p.name)}</a>` : ""}</figcaption>
    </figure>`;
  }).join("\n    ");
}

/* -------------------------------------------------------- review form -- */
const reviewForm = (slug) => `<form class="form revs__form" data-review="${slug}">
  <h3>Write a review</h3>
  <fieldset class="rate"><legend>Your rating <span class="req" aria-hidden="true">*</span></legend>
    <div class="rate__stars">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="r${n}-${slug}" name="rating" value="${n}" required><label for="r${n}-${slug}" title="${n} star${n > 1 ? "s" : ""}">★<span class="sr">${n} star${n > 1 ? "s" : ""}</span></label>`).join("")}</div></fieldset>
  <div class="field"><label for="rv-name-${slug}">Name <span class="req" aria-hidden="true">*</span></label><input id="rv-name-${slug}" name="name" autocomplete="given-name" required maxlength="80"></div>
  <div class="field"><label for="rv-email-${slug}">Email <span class="muted">(not shown)</span></label><input id="rv-email-${slug}" name="email" type="email" autocomplete="email"></div>
  <div class="field"><label for="rv-body-${slug}">Your review <span class="req" aria-hidden="true">*</span></label><textarea id="rv-body-${slug}" name="body" required minlength="10" maxlength="3000"></textarea></div>
  <div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
  <button class="btn" type="submit">Send review</button>
  <p class="form__status" role="status" aria-live="polite"></p>
</form>`;

/* ------------------------------------------------- leave-a-review form -- */
// The stand-alone review page (/leave-a-review): rating, first name + last initial, review, optional photos.
// js/leave-review.js shrinks each photo in the browser, posts to /api/reviews and uploads the photos
// straight to private storage. Reviews wait for the owner to approve them.
const leaveReviewForm = () => `<form class="form" data-leave-review data-email="${EMAIL}" action="mailto:${EMAIL}" method="post" enctype="text/plain">
  <fieldset class="rate"><legend>How would you rate it? <span class="req" aria-hidden="true">*</span></legend>
    <div class="rate__stars">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="lr-r${n}" name="rating" value="${n}" required><label for="lr-r${n}" title="${n} star${n > 1 ? "s" : ""}">\u2605<span class="sr">${n} star${n > 1 ? "s" : ""}</span></label>`).join("")}</div></fieldset>
  <div class="form__grid form__grid--name">
    <div class="field"><label for="lr-first">First name <span class="req" aria-hidden="true">*</span></label><input id="lr-first" name="first_name" autocomplete="given-name" required maxlength="40"></div>
    <div class="field"><label for="lr-last">Last initial <span class="req" aria-hidden="true">*</span></label><input id="lr-last" name="last_initial" autocomplete="off" required maxlength="1" size="2" aria-describedby="lr-name-hint"></div>
    <p class="hint wide" id="lr-name-hint">That's all we show with your review, like "Sarah M."</p>
  </div>
  <div class="field"><label for="lr-item">Which item did you get? <span class="muted">(optional)</span></label>
    <select id="lr-item" name="slug"><option value="">Not listed, or more than one</option>${listed.map((p) => `<option value="${p.slug}">${esc(p.name)}</option>`).join("")}</select></div>
  <div class="field"><label for="lr-body">Your review <span class="req" aria-hidden="true">*</span></label><textarea id="lr-body" name="body" required minlength="10" maxlength="3000" placeholder="What did you get, and how is it working out?"></textarea></div>
  <div class="field"><label for="lr-photos">Photos <span class="muted">(optional)</span></label>
    <label class="drop" for="lr-photos">${I.upload}<span><strong>Add photos</strong> or drop them here</span><small>Up to 4. We shrink them for you before sending.</small></label>
    <input class="drop__input" id="lr-photos" name="photos" type="file" multiple accept="image/*">
    <ul class="thumbs" aria-live="polite"></ul></div>
  <div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
  <div class="form__foot">
    <p class="form__note">${I.info}<span>We read every review before it goes on the site. By sending, you're OK with us showing your first name, last initial, review and photos on seawolfcove.com.</span></p>
    <button class="btn" type="submit">Send my review ${I.arrow}</button>
    <p class="form__status" role="status" aria-live="polite"></p>
  </div>
</form>`;

/* --------------------------------------------------------- quote form -- */
// Every field the brief lists. js/site.js sends it to /api/quote and uploads the files
// straight to private storage. If the database is unreachable it falls back to email.
const QUOTE_TYPES = ["Custom creation or gift", "Replacement part or problem solver", "Design and prototyping", "Print my STL file", "Something else"];
const quoteForm = () => `<form class="form" data-quote action="mailto:${EMAIL}" method="post" enctype="text/plain">
  <div class="form__grid">
    <div class="field"><label for="q-name">Your name <span class="req" aria-hidden="true">*</span></label><input id="q-name" name="name" autocomplete="name" required></div>
    <div class="field"><label for="q-email">Email <span class="req" aria-hidden="true">*</span></label><input id="q-email" name="email" type="email" autocomplete="email" required></div>
    <div class="field"><label for="q-phone">Phone <span class="muted">(optional)</span></label><input id="q-phone" name="phone" type="tel" autocomplete="tel"></div>
    <div class="field"><label for="q-type">Project type</label><select id="q-type" name="type">${QUOTE_TYPES.map((t) => `<option>${t}</option>`).join("")}</select></div>
    <div class="field wide"><label for="q-idea">Tell us about your idea <span class="req" aria-hidden="true">*</span></label><textarea id="q-idea" name="idea" required placeholder="What is it for, and what should it do? Example: a replacement clip for my dishwasher rack, about 4 cm long."></textarea></div>
    <div class="field wide"><fieldset><legend>What can you send us?</legend>
      <div class="chips">${["Photos", "A sketch", "An STL or 3D file", "The broken part", "Measurements", "Just the idea"].map((h) => `<label><input type="checkbox" name="have" value="${h}"><span>${h}</span></label>`).join("")}</div>
</fieldset></div>
    <div class="field wide"><label for="q-files">Photos, sketches or files <span class="muted">(optional)</span></label>
      <label class="drop" for="q-files">${I.upload}<span><strong>Choose files</strong> or drop them here</span><small>Photos, PDFs, STL, 3MF, OBJ or STEP. Up to 10 files, 50 MB each.</small></label>
      <input class="drop__input" id="q-files" name="files" type="file" multiple accept="image/*,.heic,.pdf,.stl,.3mf,.obj,.step,.stp,.f3d,.skp,.dxf,.svg,.txt,.zip">
      <ul class="drop__list" aria-live="polite"></ul></div>
    <div class="field wide"><label for="q-size">Measurements</label><input id="q-size" name="size" placeholder="Length, width, height, or the space it needs to fit. Rough is fine."></div>
    <div class="field"><label for="q-qty">How many?</label><input id="q-qty" name="qty" type="number" min="1" value="1" inputmode="numeric"></div>
    <div class="field"><label for="q-date">Needed by <span class="muted">(optional)</span></label><input id="q-date" name="date" type="date"></div>
    <div class="field"><label for="q-mat">Material</label><select id="q-mat" name="material"><option>Not sure, recommend one</option><option>PLA (everyday, lots of colors)</option><option>PETG (tougher, handles heat)</option><option>TPU (flexible)</option></select></div>
    <div class="field"><label for="q-color">Color <span class="muted">(if you know)</span></label><input id="q-color" name="color" placeholder="Teal, black, match my kitchen…"></div>
    <div class="hp" aria-hidden="true"><label>Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label></div>
  </div>
  <div class="form__foot">
    <p class="form__note">${I.info}<span>Nothing is charged when you send a request. We'll reply with questions or a quote, and nothing is made until you approve it.</span></p>
    <button class="btn" type="submit">Send my request ${I.arrow}</button>
    <p class="form__status" role="status" aria-live="polite"></p>
  </div>
</form>`;

const quoteBand = (title = "Have Something in Mind? <em>Let's Make It Happen.</em>", text = "Whether it's a custom gift, a hard-to-find replacement part, or an idea you've been wanting to bring to life, we'd love to hear about it.") => `
<section class="section"><div class="wrap"><div class="band" data-reveal>
  <div class="band__in">
    <div>${wave}<h2>${title}</h2><p class="lede" style="color:#c9d4de">${text}</p><div class="btn-row" style="margin-top:28px">${btn("Request a Custom Quote", "/quote", "btn--light")}</div></div>
    <ol class="steps">
      <li><div><strong>Tell us your idea</strong><span>A photo, a sketch, the broken part, measurements or a file. No CAD skills needed.</span></div></li>
      <li><div><strong>Get a quote</strong><span>We ask any questions, work out the design and send you a clear price.</span></div></li>
      <li><div><strong>Approve it</strong><span>Nothing is made or charged until you say yes.</span></div></li>
      <li><div><strong>We make it and ship it</strong><span>Printed, checked and sent from our Michigan workshop.</span></div></li>
    </ol>
  </div>
</div></div></section>`;

/* --------------------------------------------------------------- home -- */
const DOOR_IMG = { home: ["tape-holder", 1], custom: ["custom-design", 2], solve: ["custom-design", 3], proto: ["custom-design", 1] };
const DOOR_ALT = {
  home: "A painter's tape holder mounted on the wall with a roll of blue tape and a marker",
  custom: "A one-of-a-kind green cactus holder on a tan tray",
  solve: "Printed wall brackets in black and green",
  proto: "A 3D printer building a purple wolf figure layer by layer",
};
const DOOR_CTA = { home: "Shop everyday", custom: "Make it personal", solve: "Solve a problem", proto: "Start a project" };
const doors = () => `<div class="doors">
    ${data.departments.map((d, i) => `<a class="door" href="${d.page}" data-reveal>
      <div class="door__img"><img src="/assets/products/${DOOR_IMG[d.id][0]}/${DOOR_IMG[d.id][1]}-s.webp" alt="${esc(DOOR_ALT[d.id])}" width="640" height="640" loading="lazy"></div>
      <div class="door__body"><span class="door__num">0${i + 1}</span><h3>${esc(d.name)}</h3><p>${esc(d.line)}</p><span class="link-arrow">${DOOR_CTA[d.id]}</span></div>
    </a>`).join("\n    ")}
  </div>`;

const WHY = [
  [I.pin, "Made in Michigan", `Designed and printed in our own workshop in ${esc(data.shop.town)}, then packed and shipped by the people who made it.`],
  [I.wrench, "Custom solutions", "If it isn't in the shop, ask. Personal gifts, replacement parts and one-off fixes are a big part of what we do."],
  [I.bulb, "Practical and creative", "Some pieces are fun, some are useful, the best are both. Everything has to earn its place in your home."],
  [I.chat, "Personal attention", "You talk to the person designing your project, not a ticket queue. Questions get real answers."],
  [I.path, "From idea to finished product", "Bring a sketch, a measurement or a broken part. We handle the design, the testing and the printing."],
  [I.layers, "Small-batch and custom production", "One custom piece or a short production run, each printed and checked by hand."],
];

const featured = listed.filter((p) => p.featured).slice(0, 4);
const homeBody = `
<section class="hero">
  <div class="wrap hero__in">
    <div>
      <p class="eyebrow">Made in ${esc(data.shop.town)}</p>
      <h1>A Little Creativity Goes a <em>Long Way.</em></h1>
      <p class="lede">From everyday essentials and personalized creations to custom-designed solutions and prototypes, we turn ideas into things you can actually hold, use, and enjoy.</p>
      <div class="btn-row">${btn("Shop Our Creations", "/shop")}${btn("Bring Us Your Idea", "/quote", "btn--ghost")}</div>
      <ul class="hero__trust">
        <li>${I.pin}Designed and printed in Michigan</li>
        <li>${I.heart}Small business, real people</li>
        <li>${I.lock}Secure checkout</li>
      </ul>
    </div>
    <div class="hero__art">
      <div class="hero__main"><img src="/assets/products/storage-jars/1.webp" alt="Seawolf Cove screw lid storage jars in green and gray on a wooden desk" width="1400" height="1400" fetchpriority="high"></div>
      <div class="hero__side"><img src="/assets/products/pill-popper/1-s.webp" alt="Red and gray easy-grip pill poppers on a wooden table" width="640" height="640"></div>
      <div class="hero__stamp"><img src="/assets/brand/v3/badge.webp" alt="" width="360" height="360"></div>
    </div>
  </div>
</section>

<section class="section section--shell" id="explore">
  <div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">Explore Seawolf Cove</p><h2>Four ways to <em>work with us</em></h2></div><p>Buy something we've already made, ask for something personal, bring us a problem to solve, or bring us an idea to turn into something real.</p></div>
    ${doors()}
  </div>
</section>

<section class="section" id="featured">
  <div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">Featured Creations</p><h2>Ready to <em>ship</em></h2></div><a class="link-arrow" href="/shop">See everything in the shop</a></div>
    <div class="feats">
    ${featured.map(featCard).join("\n    ")}
    </div>
  </div>
</section>

${quoteBand()}

<section class="section section--sand" id="behind">
  <div class="wrap split">
    <div class="photo-pair" data-reveal>
      <figure><img src="/assets/products/custom-design/1.webp" alt="One of the Seawolf Cove printers building a purple wolf figure" width="1400" height="1400" loading="lazy"></figure>
      <figure><img src="/assets/products/print-my-stl/2-s.webp" alt="The same clip printed in gray, black, red and white" width="640" height="640" loading="lazy"></figure>
    </div>
    <div>
      <p class="eyebrow">Behind the Creations</p>
      <h2>A real workshop, <em>real people</em></h2>
      <p class="lede">Seawolf Cove is a small business run by ${esc(data.shop.owner)} in ${esc(data.shop.town)}. Every piece starts as an idea at the workbench, gets designed and tested in-house, and is printed on our own machines.</p>
      <ul class="ticks">
        <li>Designed here, often through several test prints before it's right</li>
        <li>Printed to order on our own printers, not in a factory</li>
        <li>Checked by hand, packed with care and shipped from Michigan</li>
      </ul>
      ${btn("Meet the maker", "/about", "btn--ghost")}
    </div>
  </div>
</section>

<section class="section" id="why">
  <div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">Why Seawolf Cove?</p><h2>Creativity <em>runs deep</em></h2></div></div>
    <div class="whys">
      ${WHY.map(([ic, h, t]) => `<div class="why" data-reveal><div class="why__icon">${ic}</div><h3>${h}</h3><p>${t}</p></div>`).join("\n      ")}
    </div>
  </div>
</section>

<section class="section section--shell" id="reviews">
  <div class="wrap">
    <div class="sec-head"><div><p class="eyebrow">Customer Reviews</p><h2>Kind words from <em>real customers</em></h2></div><p>We'll keep adding reviews and photos of finished orders as they come in.</p></div>
    <div class="reviews" data-site-reviews data-products="${esc(JSON.stringify(Object.fromEntries(listed.map((p) => [p.slug, p.name]))))}">
    ${reviews()}
    </div>
  </div>
</section>`;

/* ---------------------------------------------------------------- shop -- */
const shopFilters = () => {
  const chips = [["all", "All"]];
  for (const c of data.categories) if (listed.some((p) => p.category === c.id && deptOf(p) === "home")) chips.push([`c:${c.id}`, c.name]);
  for (const d of data.departments) if (d.id !== "home" && listed.some((p) => deptOf(p) === d.id)) chips.push([`d:${d.id}`, d.name]);
  return chips.map(([v, l]) => `<button class="chip" type="button" data-filter="${v}" aria-pressed="${v === "all"}">${esc(l)}</button>`).join("\n      ");
};
const shopBody = `
<header class="page-head"><div class="wrap">
  <p class="eyebrow">The shop</p>
  <h1>Shop Our <em>Creations</em></h1>
  <p class="lede">Useful, good-looking things for the house, desk, kitchen, pets and games, each one printed to order and checked by hand. Don't see what you need? <a href="/quote">Ask us to make it</a>.</p>
</div></header>
<section class="section" style="padding-top:0"><div class="wrap">
  <p class="note" data-cancel-note hidden role="status">Checkout was cancelled. Your cart is still here.</p>
  <div class="filters" role="toolbar" aria-label="Filter products">
      ${shopFilters()}
    <label class="filters__sort">Sort <select class="select" data-sort><option value="feat">Featured</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option></select></label>
  </div>
  <p class="grid-status" data-grid-status aria-live="polite">${listed.length} items</p>
  <div class="grid" data-grid>
    ${listed.map((p, i) => card(p, i)).join("\n    ")}
  </div>
</div></section>
${quoteBand("Not seeing it? <em>We can make it.</em>", "Personalized pieces, custom colors, replacement parts and brand-new ideas all start with a quick request.")}`;

/* ------------------------------------------------------------- product -- */
function productPage(p) {
  const c = cat(p.category), d = dept(deptOf(p)), range = priceRange(p);
  const url = `/product/${p.slug}`;
  const jsonld = [{
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description.join(" "), sku: p.slug,
    image: p.images.map((_, i) => `${SITE}${img(p, i + 1, false)}`), brand: { "@type": "Brand", name: "Seawolf Cove" }, material: p.material, category: c.name,
    offers: { "@type": "AggregateOffer", priceCurrency: "USD", lowPrice: (range.min / 100).toFixed(2), highPrice: (range.max / 100).toFixed(2), availability: p.hidden ? "https://schema.org/OutOfStock" : "https://schema.org/InStock", url: SITE + url, seller: { "@id": `${SITE}/#store` } },
  }, {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Shop", item: `${SITE}/shop` },
      { "@type": "ListItem", position: 2, name: d.name, item: SITE + d.page },
      { "@type": "ListItem", position: 3, name: p.name, item: SITE + url },
    ],
  }];
  const opts = p.options.map((o) => `
      <fieldset class="opt" data-key="${esc(o.key)}">
        <legend>${esc(o.label)}</legend>
        <div class="opt__vals">
          ${o.values.map((v, i) => `<label><input type="radio" name="${esc(o.key)}" value="${esc(v.value)}"${i === 0 ? " checked" : ""}><span>${esc(v.value)}${typeof v.price === "number" && o.values.some((x) => x.price !== v.price) ? ` · ${money(v.price)}` : ""}</span></label>`).join("\n          ")}
        </div>
      </fieldset>`).join("");
  const sameDept = listed.filter((x) => x.slug !== p.slug && deptOf(x) === deptOf(p));
  const related = [...sameDept.filter((x) => x.category === p.category), ...sameDept.filter((x) => x.category !== p.category), ...listed.filter((x) => x.slug !== p.slug && deptOf(x) !== deptOf(p))].slice(0, 4);
  const body = `
<div class="wrap">
  <div class="pdp" data-pdp="${p.slug}">
    <div class="pdp__gallery">
      <div class="pdp__main"><img src="${img(p, 1, false)}" alt="${esc(p.alts[0] || p.name)}" width="1400" height="1400" fetchpriority="high"></div>
      ${p.images.length > 1 ? `<div class="pdp__thumbs" role="group" aria-label="Photos">
        ${p.images.map((_, i) => `<button type="button" aria-current="${i === 0}" data-full="${img(p, i + 1, false)}" data-alt="${esc(p.alts[i] || p.name)}" aria-label="Show photo ${i + 1}: ${esc(p.alts[i] || p.name)}"><img src="${img(p, i + 1)}" alt="" width="76" height="76" loading="lazy"></button>`).join("\n        ")}
      </div>` : ""}
    </div>
    <div class="pdp__info">
      <p class="crumb"><a href="/shop">Shop</a> / <a href="${d.page}">${esc(d.name)}</a> / ${esc(c.name)}</p>
      <h1>${esc(p.name)}</h1>
      <p class="pdp__fixes">${esc(p.fixes)}</p>
      <div class="pdp__price" data-price data-from="${fromLabel(p)}" aria-live="polite">${fromLabel(p)}</div>
      <p class="pdp__ship">${p.freeShipping ? "Free US shipping. " : ""}${p.custom ? "This starts your project. The final price is quoted and agreed with you before anything is made." : "Printed to order in Michigan and checked by hand before it ships."}</p>
      ${opts}
      ${p.hidden ? `<p class="note" role="status">This piece isn't available right now. <a href="/shop">See what's in the shop</a> or <a href="/quote">ask us about it</a>.</p>` : ""}
      <div class="buy"${p.hidden ? " hidden" : ""}>
        <div class="qty" role="group" aria-label="Quantity"><button type="button" data-qty-dec aria-label="Decrease quantity">&minus;</button><output aria-live="polite">1</output><button type="button" data-qty-inc aria-label="Increase quantity">+</button></div>
        <button class="btn" type="button" data-add>${p.custom ? "Start this project" : "Add to cart"}</button>
        <p class="buy__msg" role="status"></p>
      </div>
      <ul class="assure">
        <li>${I.truck}Ships from ${esc(data.shop.town)}. Shipping is calculated at checkout.</li>
        <li>${I.lock}Secure checkout by Stripe. Discount codes go in at checkout.</li>
        <li>${I.chat}<span>Need a different size or color? <a href="/quote">Ask for a custom version</a>.</span></li>
      </ul>
      <ul class="spec">${p.specs.map((s) => `<li>${esc(s)}</li>`).join("")}<li>Material: ${esc(p.material)}</li></ul>
      <div class="pdp__copy">${p.description.map((x) => `<p>${esc(x)}</p>`).join("")}
        ${p.notes.length ? `<ul>${p.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
        ${p.note ? `<p>${esc(p.note)}</p>` : ""}
        ${p.credit ? `<p class="credit">Design credit: ${p.creditUrl ? `<a href="${esc(p.creditUrl)}" rel="noopener">${esc(p.credit)}</a>` : esc(p.credit)}</p>` : ""}
      </div>
    </div>
  </div>
</div>
<section class="section" aria-labelledby="rev-h" data-reviews="${p.slug}"><div class="wrap">
  <div class="sec-head"><h2 id="rev-h">Reviews</h2></div>
  <div class="revs"><div class="revs__list" aria-live="polite"><p class="muted">Loading reviews…</p></div>
  ${reviewForm(p.slug)}</div>
</div></section>
${related.length ? `<section class="section section--shell" aria-labelledby="related"><div class="wrap">
  <div class="sec-head"><h2 id="related">You might also like</h2><a class="link-arrow" href="/shop">Back to the shop</a></div>
  <div class="grid">${related.map((x, i) => card(x, i)).join("")}</div>
</div></section>` : ""}`;
  return page({ extra: '<script src="/js/reviews.js" defer></script>', url, title: p.name, description: `${p.fixes} ${fromLabel(p)}. Designed and 3D printed by Seawolf Cove in ${data.shop.town}.`.slice(0, 300), key: "shop", body, og: img(p, 1, false), jsonld, shop: true });
}

/* ------------------------------------------------------ department pages -- */
function deptPage({ id, url, title, eyebrow, h1, lede, imgSlug, imgN, imgAlt, preset, makes, extra = "", description }) {
  const items = listed.filter((p) => deptOf(p) === id);
  const q = `/quote?type=${encodeURIComponent(preset)}`;
  const body = `
<header class="page-head page-head--split"><div class="wrap">
  <div>
    <p class="eyebrow">${eyebrow}</p>
    <h1>${h1}</h1>
    <p class="lede">${lede}</p>
    <div class="btn-row" style="margin-top:28px">${btn("Request a quote", q)}${btn("Shop our creations", "/shop", "btn--ghost")}</div>
  </div>
  <div class="page-head__img"><img src="/assets/products/${imgSlug}/${imgN}.webp" alt="${esc(imgAlt)}" width="1400" height="1400" fetchpriority="high"></div>
</div></header>
<section class="section section--shell"><div class="wrap">
  <div class="sec-head"><div><p class="eyebrow">What we make</p><h2>${makes.title}</h2></div><p>${makes.text}</p></div>
  <div class="cards3">${makes.items.map(([h, t]) => `<div class="box" data-reveal><h3>${h}</h3><p>${t}</p></div>`).join("")}</div>
</div></section>
${extra}
<section class="section"><div class="wrap">
  <div class="sec-head"><div><p class="eyebrow">Start here</p><h2>${items.length ? "Ready to order" : "Made to order"}</h2></div>${items.length ? `<p>Order straight from the shop, or send a request for something made just for you.</p>` : ""}</div>
  ${items.length ? `<div class="grid">${items.map((p, i) => card(p, i)).join("")}</div>` : `<div class="empty-dept"><p>Every piece here is made just for you, so there's nothing to pick off a shelf. Tell us what you have in mind and we'll take it from there.</p>${btn("Request a quote", q)}</div>`}
</div></section>
${quoteBand()}`;
  return page({ url, title, description, key: id, body, og: `/assets/products/${imgSlug}/${imgN}.webp`, shop: items.length > 0 });
}

const deptPages = [
  ["custom-creations.html", deptPage({
    id: "custom", url: "/custom-creations", title: "Custom Creations: Personalized 3D Printed Gifts",
    description: "Custom keychains, nameplates, personalized gifts and one-of-a-kind 3D printed creations in your name and colors, made in Adrian, Michigan.",
    eyebrow: "Custom Creations", h1: "Made personal. <em>Made for you.</em>",
    lede: "Custom keychains, nameplates, gifts and one-of-a-kind pieces in your name and your colors. If you can picture it, ask. You don't need to see it listed to request it.",
    imgSlug: "custom-design", imgN: 2, imgAlt: "A one-of-a-kind green cactus holder on a tan tray", preset: "Custom creation or gift",
    makes: { title: "Personal pieces, <em>any occasion</em>", text: "Small or sentimental, fun or practical, every custom creation is designed around you.", items: [
      ["Keychains and tags", "Names, initials, logos and shapes, in the colors you choose."],
      ["Nameplates and signs", "Desk plates, door signs and labels for the home, office or workshop."],
      ["Gifts and special occasions", "Birthdays, weddings, holidays and thank-yous, made to mean something."],
      ["Personalized accessories", "Holders, stands and everyday items with your touch on them."],
      ["Custom colors", "Love something in the shop but want it in another color? Just ask."],
      ["One-of-a-kind ideas", "Something nobody else has. Tell us the idea and we'll help shape it."],
    ] },
  })],
  ["problem-solvers.html", deptPage({
    id: "solve", url: "/problem-solvers", title: "Problem Solvers: Custom 3D Printed Replacement Parts",
    description: "Replacement parts, brackets, mounts, adapters and hard-to-find plastic components, custom 3D printed in Adrian, Michigan. Send photos and measurements for a quote.",
    eyebrow: "Problem Solvers", h1: "Broken, missing or <em>never made?</em>",
    lede: "Replacement parts, brackets, mounts, adapters and hard-to-find plastic pieces, made to fit. Send a photo and a few measurements and we'll figure out the rest.",
    imgSlug: "custom-design", imgN: 3, imgAlt: "Printed wall brackets in black and green", preset: "Replacement part or problem solver",
    makes: { title: "Real fixes for <em>real things</em>", text: "Plastic parts break, get lost and go out of production. We can usually make a better one.", items: [
      ["Replacement parts", "Clips, knobs, covers, caps and housings for appliances, furniture and gear."],
      ["Brackets and mounts", "Hold it under the desk, on the wall or inside the cabinet, exactly where you want it."],
      ["Adapters", "Make two things fit together that were never designed to."],
      ["Specialty holders", "Custom holders and organizers sized to your tools, gear or space."],
      ["Custom fittings", "Spacers, shims, plugs and fittings made to your measurements."],
      ["Hard-to-find components", "Discontinued or impossible to buy? Send the old one or a photo."],
    ] },
    extra: `<section class="section"><div class="wrap split">
  <div><p class="eyebrow">What to send</p><h2>Help us get it <em>right</em></h2><p class="lede">The more we can see, the faster we can quote. Don't worry if you don't have everything.</p>
  <ul class="ticks"><li>Photos from a few angles, with a ruler or coin for scale</li><li>Measurements, even rough ones, of the part or the space it fits</li><li>The make and model of what it belongs to, if you know it</li><li>The broken part itself, if you'd like to mail it to us</li></ul>
  ${btn("Request a quote", "/quote?type=" + encodeURIComponent("Replacement part or problem solver"))}</div>
  <figure class="photo" data-reveal><img src="/assets/products/replacement-parts/1.webp" alt="A can cooler with a printed black lid and blue insert" width="1400" height="1400" loading="lazy"></figure>
</div></section>`,
  })],
  ["design-prototyping.html", deptPage({
    id: "proto", url: "/design-prototyping", title: "Design & Prototyping: CAD Design and 3D Printed Prototypes",
    description: "Custom CAD design, product development, prototypes, functional testing, small-batch production and printing from your STL files, in Adrian, Michigan. No CAD experience needed.",
    eyebrow: "Design &amp; Prototyping", h1: "From sketch to <em>prototype.</em>",
    lede: "Custom CAD design, prototypes, testing and small-batch production. You don't need to know CAD or 3D printing to work with us. Bring a sketch, an idea, a broken part, measurements or an existing file, and we'll help figure out the rest.",
    imgSlug: "custom-design", imgN: 1, imgAlt: "A Seawolf Cove printer building a purple wolf figure layer by layer", preset: "Design and prototyping",
    makes: { title: "The technical side, <em>made approachable</em>", text: "For inventors, makers, small businesses and anyone with an idea worth testing.", items: [
      ["Custom CAD design", "We turn your sketch, photos or measurements into a precise 3D model."],
      ["Product development", "Shape an idea into something that works, looks right and can be made."],
      ["Prototypes", "Hold your design in your hand, test it, and see what to change."],
      ["Design modifications", "Adjust an existing model or part so it fits, works or lasts better."],
      ["Functional testing and refinement", "Several test prints if that's what it takes to get it right."],
      ["Small-batch production", "Once it's right, a short run of the finished piece."],
    ] },
    extra: `<section class="section"><div class="wrap split split--flip">
  <div><p class="eyebrow">How a project works</p><h2>You bring the idea. <em>We do the rest.</em></h2>
  <ol class="steps steps--light" style="margin-top:24px">
    <li><div><strong>Share what you have</strong><span>A sketch, photos, measurements, a broken part or an STL file.</span></div></li>
    <li><div><strong>We design and quote</strong><span>We model it in CAD, ask questions and send a clear price.</span></div></li>
    <li><div><strong>Prototype and refine</strong><span>Test prints until it fits and works the way it should.</span></div></li>
    <li><div><strong>Finish or produce</strong><span>One final piece or a small batch, checked and shipped.</span></div></li>
  </ol>
  <p style="margin-top:24px">Already have a file? We print customer STL files too. <a href="/quote?type=${encodeURIComponent("Print my STL file")}">Send it with a quote request.</a></p></div>
  <figure class="photo" data-reveal><img src="/assets/products/print-my-stl/2.webp" alt="A small batch of the same clip printed in gray, black, red and white" width="1400" height="1400" loading="lazy"></figure>
</div></section>`,
  })],
];

/* ------------------------------------------------------- simple pages -- */
const simpleHead = (eyebrow, h1, lede) => `<header class="page-head"><div class="wrap"><p class="eyebrow">${eyebrow}</p><h1>${h1}</h1>${lede ? `<p class="lede">${lede}</p>` : ""}</div></header>`;
const prose = (html) => `<section class="section" style="padding-top:0"><div class="wrap"><div class="prose">${html}</div></div></section>`;
const faqItem = (q, a) => `<details><summary>${q}</summary><p>${a}</p></details>`;

const FAQ = [
  ["Ordering", [
    ["How do I order something from the shop?", "Choose your options, add it to your cart and check out. Payment is handled securely by Stripe, and you'll get a confirmation email with your order details."],
    ["Do you take discount codes?", "Yes. If you have a code, enter it on the checkout page before you pay."],
    ["Will colors match the photos exactly?", "Very close, but colors can vary a little between screens and filament batches."],
  ]],
  ["Custom projects and quotes", [
    ["Do I need to know CAD or 3D printing?", "Not at all. Bring a sketch, an idea, a broken part, measurements or an existing file, and we'll help figure out the rest."],
    ["How does a custom quote work?", "Send a request with as much detail as you have. We'll reply with any questions, work out the design and send you a quote. Nothing is made or charged until you approve it."],
    ["What can I send you?", "Photos, sketches, measurements, STL or other 3D files, or the broken part itself. Photos with a ruler or coin for scale are a big help."],
    ["How much does a custom project cost?", "It depends on the size, material, print time and how much design work is involved. Your quote spells out the price before anything happens, and you don't pay until you approve it."],
    ["Can you make more than one?", "Yes. We do one-of-a-kind pieces and small-batch production runs."],
    ["Are my ideas kept private?", "Yes. Your designs and ideas are used only for your project and never shared."],
  ]],
  ["Materials and care", [
    ["What are your pieces made of?", "Most pieces are PLA, a plant-based plastic that comes in lots of colors. We also print in PETG for strength and heat resistance, and TPU for flexible parts."],
    ["What are the fine lines on the surface?", "Layer lines. 3D printing builds each piece one thin layer at a time, and these lines are a normal part of the process. They don't affect how anything works."],
    ["Can it go in the dishwasher or a hot car?", "Please don't. PLA can soften with high heat, so keep it out of dishwashers and very hot places."],
  ]],
  ["Shipping and returns", [
    ["Where do you ship?", `Everything ships from ${esc(data.shop.town)} to addresses in the United States. See <a href="/shipping-returns">Shipping and Returns</a> for details.`],
    ["How much is shipping, and how long does it take?", `Shipping is calculated at checkout, and you'll see the exact amount before you pay. Most pieces are printed to order and ship within a few business days, and most orders arrive within 3 to 10 business days of ordering. Details are on the <a href="/shipping-returns">Shipping and Returns</a> page.`],
    ["Can I return something?", `Shop items can be returned within 30 days. Custom and personalized pieces are made just for you, so they can't be returned unless something is wrong with them. Read the full <a href="/shipping-returns">returns policy</a>.`],
    ["What if my order arrives damaged or isn't right?", `Email <a href="mailto:${EMAIL}">${EMAIL}</a> with a photo and your order details. We'll replace it or refund you, and we cover the shipping.`],
  ]],
];

const simplePages = [
  ["quote.html", page({ url: "/quote", title: "Request a Custom Quote", description: "Request a quote for custom 3D printing in Adrian, Michigan: personalized gifts, replacement parts, CAD design, prototypes or printing your STL file.",
    body: `${simpleHead("Request a custom quote", "Bring us your <em>idea.</em>", "Tell us what you have in mind. You don't need to know anything technical: a description, a photo or a rough measurement is a great start.")}
<section class="section" style="padding-top:0"><div class="wrap split" style="align-items:start">
  <div>${quoteForm()}</div>
  <div>
    <h2 style="font-size:var(--sc-text-2xl)">What happens next</h2>
    <ol class="steps steps--light" style="margin:22px 0 32px">
      <li><div><strong>We read your request</strong><span>Every request is read by the person who'll design it.</span></div></li>
      <li><div><strong>We ask any questions</strong><span>Sometimes we need a photo, a measurement or a little more detail.</span></div></li>
      <li><div><strong>You get a quote</strong><span>A clear price and timeline for your project.</span></div></li>
      <li><div><strong>You approve it</strong><span>Nothing is made or charged until you say yes.</span></div></li>
      <li><div><strong>We make it and ship it</strong><span>We'll keep you updated from production to delivery.</span></div></li>
    </ol>
    <figure class="photo"><img src="/assets/products/custom-design/3.webp" alt="Printed wall brackets in black and green" width="1400" height="1400" loading="lazy"></figure>
  </div>
</div></section>` })],

  ["about.html", page({ url: "/about", key: "about", title: "About Us", description: `Seawolf Cove is a small creative 3D printing business in ${data.shop.town}: everyday creations, custom pieces, problem solvers and prototypes.`,
    body: `<header class="page-head page-head--split"><div class="wrap">
  <div><p class="eyebrow">About Seawolf Cove</p><h1>A creative business <em>that makes things.</em></h1>
  <p class="lede">Sometimes those things are fun. Sometimes they're practical. Sometimes they're highly technical. But they all start with an idea.</p></div>
  <div class="page-head__img"><img src="/assets/products/custom-design/1.webp" alt="A Seawolf Cove printer building a purple wolf figure" width="1400" height="1400"></div>
</div></header>
${prose(`<figure class="photo maker-photo"><img src="/assets/people/brea.webp" srcset="/assets/people/brea-sm.webp 600w, /assets/people/brea.webp 900w" sizes="(max-width: 720px) 100vw, 320px" alt="${esc(data.shop.owner)}, the maker behind Seawolf Cove, in a burgundy suit by a window" width="900" height="1350" loading="lazy"><figcaption>${esc(data.shop.owner)}, the maker behind Seawolf Cove</figcaption></figure>
<p>Seawolf Cove is a small, Michigan-based studio run by ${esc(data.shop.owner)} in ${esc(data.shop.town)}. We design and 3D print useful, clever and occasionally downright nerdy things that make everyday life a little easier, and we make custom pieces for people who can't find what they need anywhere else.</p>
<p>You can buy something we've already created, ask us to make something personal, bring us a problem that needs solving, or bring us an idea that needs to become reality. Someone looking for a personalized keychain is just as welcome here as someone who needs a custom-engineered replacement part.</p>
<h2>How we work</h2>
<p>Every product starts with an idea, gets designed and tested in-house, and is printed to order on our own printers. We care about making things that aren't just nice to look at, but are actually useful, durable and worth having.</p>
<p class="foot__tag" style="color:var(--sc-teal-deep);font-size:1.5rem">Make useful things. Solve problems. Keep creating.</p>
<h2>About the layer lines</h2>
<p>Look closely at anything we make and you'll see fine horizontal lines. That's each layer of the print, laid down one pass at a time. It's a normal part of 3D printing, and it's how you know it was made here.</p>
${data.products.some((p) => p.credit) ? `<h2>Credited designers</h2><p>A few pieces are printed from designs by independent designers, used under their license and credited on each product page.</p><ul>${data.products.filter((p) => p.credit).map((p) => `<li><a href="/product/${p.slug}">${esc(p.name)}</a>: ${p.creditUrl ? `<a href="${esc(p.creditUrl)}" rel="noopener">${esc(p.credit)}</a>` : esc(p.credit)}</li>`).join("")}</ul>` : ""}
<div class="btn-row" style="margin-top:32px">${btn("Shop our creations", "/shop")}${btn("Bring us your idea", "/quote", "btn--ghost")}</div>`)}` })],

  ["contact.html", page({ url: "/contact", title: "Contact", description: `Contact Seawolf Cove, a custom 3D printing studio in ${data.shop.town}.`,
    body: `${simpleHead("Contact", "Say <em>hello.</em>", "Questions about an order, a product or an idea? We'd love to hear from you.")}
<section class="section" style="padding-top:0"><div class="wrap"><div class="cards3">
  <div class="box"><div class="why__icon">${I.mail}</div><h3>Email</h3><p>The best way to reach us. We read every message and reply by email.</p><p><a href="mailto:${EMAIL}">${EMAIL}</a></p></div>
  <div class="box"><div class="why__icon">${I.wrench}</div><h3>Custom projects</h3><p>For custom pieces, replacement parts and prototypes, the quote form gets us everything we need.</p><p><a class="link-arrow" href="/quote">Request a quote</a></p></div>
  <div class="box"><div class="why__icon">${I.pin}</div><h3>Where we are</h3><p>Our workshop is in ${esc(data.shop.town)}. We sell online and ship across the United States.</p><p><a class="link-arrow" href="/shipping-returns">Shipping and returns</a></p></div>
</div></div></section>` })],

  ["faq.html", page({ url: "/faq", title: "FAQ", description: "Answers about ordering, custom quotes, materials, care, shipping and returns at Seawolf Cove.",
    jsonld: [{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.flatMap(([, qs]) => qs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a.replace(/<[^>]+>/g, "") } }))) }],
    body: `${simpleHead("Questions", "Frequently asked <em>questions</em>", `Can't find your answer? Email <a href="mailto:${EMAIL}">${EMAIL}</a>.`)}
<section class="section" style="padding-top:0"><div class="narrow faq">
${FAQ.map(([h, qs]) => `<h2>${h}</h2>${qs.map(([q, a]) => faqItem(q, a)).join("")}`).join("\n")}
</div></section>` })],

  ["shipping-returns.html", page({ url: "/shipping-returns", title: "Shipping and Returns", description: "Shipping, processing times and returns for Seawolf Cove orders, shipped from Adrian, Michigan.",
    body: `${simpleHead("Policies", "Shipping and <em>returns</em>", "")}
${prose(`<h2>Shipping</h2>
<ul><li>Orders ship from our workshop in ${esc(data.shop.town)}.</li><li>We currently ship to addresses in the United States only.</li><li>Shipping is calculated at checkout, and you'll see the exact amount before you pay.</li><li>Most pieces are printed to order, so please allow a few business days for printing, checking and packing before your order ships.</li><li>Once your order ships, most orders arrive within 3 to 10 business days of the day you ordered. The estimate shown at checkout is the one to go by.</li><li>Custom projects follow the timeline in your approved quote.</li><li>You'll get an email when your order is confirmed. Wondering where your order is? Email <a href="mailto:${EMAIL}">${EMAIL}</a> with your name or order details.</li></ul>
<h2>Changing or canceling an order</h2>
<p>Because every piece is printed to order, tell us as soon as you can if you need to change or cancel. We can change or cancel an order only if we haven't started printing it. Email <a href="mailto:${EMAIL}">${EMAIL}</a> with your order details.</p>
<h2>Returns and exchanges</h2>
<ul><li>Shop items can be returned or exchanged within 30 days of delivery.</li><li>Items must come back unused and in their original condition.</li><li>To start a return, email <a href="mailto:${EMAIL}">${EMAIL}</a> with your order details, and wait for our reply before you send anything back.</li><li>Return shipping is paid by the buyer, unless your item arrived damaged or wasn't what you ordered (see below).</li><li>Once we receive and check your return, we'll refund your original payment method or send your exchange. Your bank may take a few business days to show a refund.</li></ul>
<h2>Custom and personalized orders</h2>
<p>Custom and personalized pieces are made to your specifications, so they can't be resold and can't be returned or exchanged because of a change of mind. If something isn't right with a custom order, email us and we'll work with you to fix it.</p>
<h2>Damaged or wrong item?</h2>
<p>If your order arrives damaged or isn't what you ordered, email <a href="mailto:${EMAIL}">${EMAIL}</a> with a photo and your order details. We'll replace it or refund you, and we cover the shipping.</p>`)}` })],

  ["privacy.html", page({ url: "/privacy", title: "Privacy Policy", description: "How Seawolf Cove collects, uses and protects your information.",
    body: `${simpleHead("Policies", "Privacy <em>policy</em>", `Last updated ${longDate(TODAY)}.`)}
${prose(`<p>Seawolf Cove ("we", "us") respects your privacy. This policy explains what we collect when you use seawolfcove.com, why we collect it, and who else handles it.</p>
<h2>What we collect</h2>
<ul><li><strong>Orders.</strong> Your name, email, phone number, billing and shipping address, any note you add at checkout, and what you ordered, so we can make and ship your order and contact you about it.</li><li><strong>Payments.</strong> Payments are processed by Stripe. Your card details go directly to Stripe and never touch our site or our records.</li><li><strong>Quote requests.</strong> Your name, email, optional phone number, the details of your project and any photos or files you upload. We may also keep notes about your project, such as the colors or material you chose.</li><li><strong>Reviews.</strong> Your first name and last initial, your star rating, what you wrote and any photos you add. A review is shown on the site only after we have read it. Photos are shrunk in your browser before they are sent, which also removes any location details stored inside them. The review form on a product page also lets you add an email address. If you do, we keep it with your customer record and never show it.</li><li><strong>Your account.</strong> If you sign in at <a href="/account">Your Account</a>, we keep your email address and link it to your orders and quotes. There is no password: we email you a one-time sign-in link, and your browser keeps a sign-in token until you sign out.</li><li><strong>Your cart.</strong> Your cart is saved in your own browser so it's still there when you come back. We don't receive it until you check out.</li><li><strong>Analytics and cookies.</strong> We use Google Analytics, which sets cookies and records things like the pages you view, your device and browser type, and your approximate location. It doesn't tell us who you are. You can opt out with <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener">Google's opt-out add-on</a>.</li><li><strong>Server logs.</strong> Our hosting provider records technical details of each visit, such as your IP address and the page requested, to keep the site running and secure.</li></ul>
<h2>How we use it</h2>
<p>We use your information to fill and ship orders, answer questions, prepare quotes, send order updates and improve the site. We never sell your information.</p>
<h2>Who handles your information</h2>
<p>We share your information only with the services needed to run the shop:</p>
<ul><li><strong>Stripe</strong> takes payments and collects your billing details, shipping address and phone number at checkout.</li><li><strong>Supabase</strong> stores our order, quote, review and account records, and the files and photos you upload. Files you send with a quote are kept in private storage that only we can open.</li><li><strong>Vercel</strong> hosts the website.</li><li><strong>Google</strong> provides Google Analytics and the fonts used on our pages, so Google receives your IP address when your browser loads them. The sign-in page also loads a code library from the jsDelivr network.</li><li><strong>Shipping carriers</strong> and the service we use to buy postage receive your name and delivery address so your order can be delivered.</li><li><strong>Our email service</strong> sends order, quote and sign-in emails.</li></ul>
<h2>Your designs and ideas</h2>
<p>Ideas, photos and files you send for a custom project are used only for that project and are never shared or sold.</p>
<h2>How long we keep it</h2>
<p>We keep order records for as long as we need them for taxes, accounting and customer support, and as long as the law requires. Quote requests and the files you send with them are kept while your project is active, and afterward in case you want to reorder, until you ask us to delete them. Reviews stay on the site until you ask us to remove them.</p>
<h2>Your choices</h2>
<p>You can ask us to see, correct or delete the information we hold about you at any time by emailing <a href="mailto:${EMAIL}">${EMAIL}</a>. We'll reply as soon as we can. Some records, such as paid orders, we may have to keep for tax and legal reasons.</p>
<h2>Security</h2>
<p>We use well-known services to run the shop and keep uploaded files in private storage. No method of sending or storing information online is completely secure, so we can't promise absolute security.</p>
<h2>Children</h2>
<p>Seawolf Cove is for adults and isn't directed to children under 13. We don't knowingly collect information from children.</p>
<h2>Changes to this policy</h2>
<p>We may update this policy from time to time. The date at the top shows when it last changed.</p>
<h2>Contact</h2>
<p>Questions about this policy: <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>`)}` })],

  ["terms.html", page({ url: "/terms", title: "Terms and Conditions", description: "Terms and conditions for shopping and custom orders at Seawolf Cove.",
    body: `${simpleHead("Policies", "Terms and <em>conditions</em>", `Last updated ${longDate(TODAY)}.`)}
${prose(`<p>These terms apply when you browse seawolfcove.com, buy from our shop, or work with Seawolf Cove on a custom project. By placing an order you agree to them.</p>
<h2>Products and pricing</h2>
<p>Prices are in US dollars. We do our best to show every product accurately, but colors can vary slightly between screens and filament batches, and 3D printed pieces show fine layer lines as a normal part of the process.</p>
<h2>Orders and payment</h2>
<p>Payment is taken securely through Stripe when you check out. We may cancel and refund an order if an item can't be made or a price was shown in error.</p>
<h2>Custom projects and quotes</h2>
<p>Custom work begins with a quote. A quote is not an order: nothing is made or charged until you approve it. Once approved and paid, the quote becomes your order and follows the timeline we agreed.</p>
<p>We make custom and replacement parts from the photos, measurements and files you send, so how well a part fits depends on how accurate that information is. We'll tell you if we have doubts, but we can't guarantee that a part will match the original or fit every make and model. We may decline any project, for example if it copies someone else's protected design, logo or trademark, or if it is unsafe or unlawful.</p>
<h2>Your files and designs</h2>
<p>You keep ownership of the designs, images, logos and files you send us, and you confirm you have the right to use them. You let us use them only to quote, design, print and ship your project. We don't share them (see our <a href="/privacy">Privacy Policy</a>), and you can ask us to delete them at any time. Designs we create for you remain Seawolf Cove's work unless we agree otherwise in writing. You own the printed item you buy.</p>
<h2>Shipping and returns</h2>
<p>Shipping and returns are covered in our <a href="/shipping-returns">Shipping and Returns</a> policy.</p>
<h2>Use, care and safety</h2>
<p>Our products are made for everyday household use. Follow the care notes on each product, keep PLA pieces away from high heat such as hot cars and dishwashers, and don't use any item for a purpose it wasn't designed for.</p>
<p>Our products are not medical devices, and unless a product page says so they are not intended for food contact, for load-bearing or structural use, or for safety-critical applications such as vehicle, climbing or life-safety equipment. Easy-grip tools like the Pill Popper are everyday convenience tools. They don't replace advice from a doctor, pharmacist or occupational therapist. Some products contain magnets: keep them away from young children and pets, and from anyone with a pacemaker or other implanted medical device. You are responsible for deciding whether a product is suitable for your use.</p>
<h2>Warranty and liability</h2>
<p>If something arrives damaged or isn't what you ordered, we'll handle it as described in <a href="/shipping-returns">Shipping and Returns</a>. Apart from that, and to the fullest extent the law allows, our products and this site are provided "as is," without any other warranties, express or implied. Some states don't allow limits on implied warranties, so this may not apply to you.</p>
<p>To the fullest extent the law allows, Seawolf Cove is not liable for indirect, incidental or consequential damages from the use of our products or this site, and our total liability for any claim about an order is limited to the amount you paid for that order. Nothing in these terms limits any right you have under the law that can't be limited or waived.</p>
<h2>Designs and content</h2>
<p>Seawolf Cove designs, photos and site content belong to Seawolf Cove.${data.products.some((p) => p.credit) ? " Designs printed under license from independent designers are credited on their product pages." : ""}</p>
<h2>Governing law</h2>
<p>These terms are governed by the laws of the State of Michigan, without regard to its conflict-of-law rules.</p>
<h2>Changes to these terms</h2>
<p>We may update these terms from time to time. The date at the top shows when they last changed, and your order is covered by the terms in effect when you placed it.</p>
<h2>Contact</h2>
<p>Questions about these terms: <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>`)}` })],

  ["leave-a-review.html", page({ url: "/leave-a-review", key: "review", title: "Leave a Review", description: "Share how your Seawolf Cove order turned out. Add a star rating, a few words and, if you like, photos.", noindex: true, extra: '<script src="/js/leave-review.js" defer></script>',
    body: `${simpleHead("Leave a review", "How did it <em>turn out?</em>", "Thank you for choosing Seawolf Cove. A few honest words, and a photo if you have one, help the next person decide and help us make better things.")}
<section class="section" style="padding-top:0"><div class="wrap split" style="align-items:start">
  <div>${leaveReviewForm()}</div>
  <div>
    <h2 style="font-size:var(--sc-text-2xl)">What happens next</h2>
    <ol class="steps steps--light" style="margin:22px 0 32px">
      <li><div><strong>We read it</strong><span>Every review is read by the person who made your order.</span></div></li>
      <li><div><strong>It goes on the site</strong><span>After a quick look, it's posted with your first name and last initial.</span></div></li>
      <li><div><strong>You're done</strong><span>No account and no email needed.</span></div></li>
    </ol>
    <p class="muted">Something not right with your order? Please <a href="/contact">contact us</a> first so we can fix it.</p>
  </div>
</div></section>` })],
  ["approve.html", page({ url: "/approve", title: "Your Quote", description: "Review and approve your Seawolf Cove quote.", noindex: true, extra: '<script src="/js/approve.js" defer></script>',
    body: `${simpleHead("Your custom quote", "Your <em>quote</em>", "")}
<section class="section" style="padding-top:0"><div class="wrap"><div class="quote-card" data-approve><p class="muted">Loading your quote…</p></div></div></section>` })],

  ["account.html", page({ url: "/account", title: "Your Account", description: "Sign in to see your Seawolf Cove orders and quotes.", noindex: true,
    extra: `<script>window.SWC_SUPABASE={url:"${SUPABASE_URL}",key:"${SUPABASE_PUBLISHABLE_KEY}"}</script><script type="module" src="/js/account.js"></script>`,
    body: `${simpleHead("Your account", "Orders and <em>quotes</em>", "")}
<section class="section" style="padding-top:0"><div class="wrap" data-account>
  <form class="form acct-signin" data-signin hidden>
    <h2>Sign in with your email</h2>
    <p>No password needed. Enter the email you used for your order or quote and we'll send you a sign-in link.</p>
    <div class="field"><label for="acct-email">Email</label><input id="acct-email" name="email" type="email" autocomplete="email" required></div>
    <button class="btn" type="submit">Email me a sign-in link</button>
    <p class="form__status" role="status" aria-live="polite"></p>
  </form>
  <div data-dash hidden></div>
  <p class="muted" data-loading>Loading…</p>
</div></section>` })],

  ["success.html", page({ url: "/success", title: "Thank You", description: "Your Seawolf Cove order is in.", noindex: true,
    body: `${simpleHead("Order confirmed", "Thank <em>you!</em>", "Your order is in and a confirmation is on its way to your email. We'll print it, check it and ship it from Michigan. If you ordered custom work, we'll be in touch about the details.")}
<section class="section" style="padding-top:0"><div class="wrap"><div class="btn-row">${btn("Keep shopping", "/shop")}${btn("Back to home", "/", "btn--ghost")}</div></div></section>
<script>try{localStorage.removeItem("swc-bag-v1")}catch(e){}</script>` })],
];

/* ---------------------------------------------------------------- write -- */
await mkdir(path.join(root, "product"), { recursive: true });
const known = new Set(data.products.map((p) => `${p.slug}.html`));
for (const f of await readdir(path.join(root, "product"))) if (f.endsWith(".html") && !known.has(f)) await unlink(path.join(root, "product", f));
for (const p of data.products) await writeFile(path.join(root, "product", `${p.slug}.html`), productPage(p));

const files = [
  ["index.html", page({ url: "/", key: "home", title: `Seawolf Cove | Custom 3D Printing in ${data.shop.town}`, description: "Everyday creations, personalized gifts, replacement parts and prototypes, designed and 3D printed in Adrian, Michigan. Shop our creations or bring us your idea.", body: homeBody, shop: true, extra: '<script src="/js/home-reviews.js" defer></script>' })],
  ["shop.html", page({ url: "/shop", key: "shop", title: "Shop Our Creations", description: "Shop 3D printed organizers, household helpers, easy-grip tools and more, designed and printed to order in Adrian, Michigan. Secure checkout.", body: shopBody, shop: true })],
  ...deptPages, ...simplePages,
];
for (const [f, html] of files) await writeFile(path.join(root, f), html);

const urls = [...files.filter(([f]) => !["success.html", "approve.html", "account.html", "leave-a-review.html"].includes(f)).map(([f]) => f === "index.html" ? "/" : "/" + f.replace(/\.html$/, "")), ...listed.map((p) => `/product/${p.slug}`)];
await writeFile(path.join(root, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${TODAY}</lastmod></url>`).join("\n")}\n</urlset>\n`);
await writeFile(path.join(root, "robots.txt"), `User-agent: *\nAllow: /\nDisallow: /success\nDisallow: /approve\nDisallow: /account\nDisallow: /leave-a-review\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`built ${files.length} pages, ${data.products.length} product pages, sitemap with ${urls.length} URLs`);
