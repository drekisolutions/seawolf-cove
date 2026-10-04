// Builds every page from data/products.json and src/index.html.
//   node tools/build-pages.mjs
// Output: index.html, shop.html, product/<slug>.html, custom.html, story.html,
// faq.html, success.html. Edit the sources here, not the generated files.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(await readFile(path.join(root, "data/products.json"), "utf8"));
const SITE = "https://seawolfcove.com";
// Products hidden by the Etsy sync (listing no longer active) keep their page but leave every list.
const listed = data.products.filter((p) => !p.hidden);
// Google Analytics 4 measurement ID (GA4 → Admin → Data streams → Web), e.g. "G-ABC123XYZ".
// Leave empty to build the site without analytics.
const GA4_ID = "G-3VJBD40M9M";
if (GA4_ID && !/^G-[A-Z0-9]+$/.test(GA4_ID)) throw new Error(`GA4_ID "${GA4_ID}" doesn't look like a measurement ID (G-...)`);
// Only the live site reports: local previews and automated checks never load the tag.
const ga4 = GA4_ID ? `<script>if(/(^|\\.)seawolfcove\\.com$|^seawolf-cove\\.vercel\\.app$/.test(location.hostname)){var s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id=${GA4_ID}";document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments);};gtag("js",new Date());gtag("config","${GA4_ID}");}</script>
` : "";
const money = (c) => "$" + (c / 100).toFixed(2);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function priceRange(p) {
  const vals = [];
  if (p.basePrice) vals.push(p.basePrice);
  for (const o of p.options) for (const v of o.values) if (typeof v.price === "number") vals.push(v.price);
  if (p.priceMatrix) for (const [k, v] of Object.entries(p.priceMatrix)) if (!k.startsWith("_")) vals.push(v);
  return { min: Math.min(...vals), max: Math.max(...vals) };
}
const fromLabel = (p) => { const r = priceRange(p); return r.min === r.max ? money(r.min) : "From " + money(r.min); };

const ICON = {
  bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  fin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h14"/><path d="M13 6l6 6-6 6"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" width="20" height="20"><path d="M4 8h16M4 16h16"/></svg>',
};
export const btn = (label, href, cls = "", extra = "") =>
  `<a class="btn ${cls}" href="${href}" ${extra}><span class="btn__roll"><span>${label}</span><span aria-hidden="true">${label}</span></span>${ICON.fin}</a>`;

function head({ title, description, r, extraCss = "", jsonld = "", ogImage = "assets/v2/stage-part.webp" }) {
  return `<!doctype html>
<html lang="en" data-root="${r}">
<head>
<meta charset="utf-8">
${ga4}<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}/${ogImage}">
<meta name="theme-color" content="#060B16">
<link rel="icon" href="${r}assets/favicon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@800;900&family=IBM+Plex+Mono:wght@500&family=Public+Sans:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${r}scrollcraft.css">
<link rel="stylesheet" href="${r}css/site.css">
${extraCss}
${jsonld}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>`;
}

function nav(r, current) {
  const link = (href, label, key) => `<li><a href="${r}${href}"${current === key ? ' aria-current="page"' : ""}>${label}</a></li>`;
  return `
<header class="bar">
  <a class="bar__brand" href="${r}index.html" aria-label="Seawolf Cove home"><img src="${r}assets/brand/lockup.png" alt="" width="630" height="200"></a>
  <nav aria-label="Main">
    <ul class="bar__links">
      ${link("index.html#how", "How it works", "how")}
      ${link("shop.html", "Shop", "shop")}
      ${link("story.html", "Story", "story")}
      ${link("faq.html", "FAQ", "faq")}
    </ul>
  </nav>
  ${btn("Request a quote", r + "custom.html#quote", "btn--solid btn--sm")}
  <button class="bar__menu" type="button" aria-expanded="false" aria-controls="sheet">${ICON.menu}<span>Menu</span></button>
  <button class="bar__bag" type="button" data-bag-open aria-label="Open bag">${ICON.bag}<span class="bag-count" data-n="0">0</span></button>
</header>
<div class="sheet" id="sheet" role="dialog" aria-modal="true" aria-label="Menu">
  <button class="icon-btn sheet__close" type="button" aria-label="Close menu">${ICON.close}</button>
  <ol>
    <li><a href="${r}custom.html#quote">Request a quote</a></li>
    <li><a href="${r}index.html#how">How it works</a></li>
    <li><a href="${r}shop.html">Shop</a></li>
    <li><a href="${r}story.html">Our story</a></li>
    <li><a href="${r}faq.html">FAQ</a></li>
  </ol>
</div>`;
}

/* The work order. One form, used on the home close and the custom page.
   It opens the visitor's email app with the ticket written out (js/site.js);
   without JavaScript it still posts to the same address, never a GET. */
export const quoteForm = (r, id = "quote") => `
<form class="ticket" data-quote id="${id}-form" action="mailto:info@seawolfcove.com" method="post" enctype="text/plain">
  <div class="ticket__head"><img src="${r}assets/brand/lockup.png" alt="Seawolf Cove" width="630" height="200"><span class="data">Work order<br>Custom design + 3D printing</span></div>
  <div class="ticket__body">
    <div class="field"><label for="${id}-name">Your name</label><input id="${id}-name" name="name" type="text" autocomplete="name" required></div>
    <div class="field"><label for="${id}-email">Email for the quote</label><input id="${id}-email" name="email" type="email" autocomplete="email" required></div>
    <div class="field field--wide"><label for="${id}-idea">What do you need made?</label><textarea id="${id}-idea" name="idea" required placeholder="A bracket to hold my router under the desk, about 10 cm wide."></textarea></div>
    <div class="field field--wide"><fieldset><legend>What you can send</legend>
      <div class="choices">
        <label><input type="checkbox" name="have" value="Photos"><span>Photos</span></label>
        <label><input type="checkbox" name="have" value="A sketch"><span>A sketch</span></label>
        <label><input type="checkbox" name="have" value="The broken part"><span>The broken part</span></label>
        <label><input type="checkbox" name="have" value="Measurements"><span>Measurements</span></label>
        <label><input type="checkbox" name="have" value="An STL file"><span>An STL file</span></label>
      </div></fieldset></div>
    <div class="field"><fieldset><legend>Material</legend>
      <div class="choices">
        <label><input type="radio" name="material" value="PLA"><span>PLA</span></label>
        <label><input type="radio" name="material" value="PETG"><span>PETG</span></label>
        <label><input type="radio" name="material" value="Not sure" checked><span>Not sure</span></label>
      </div></fieldset></div>
    <div class="field"><label for="${id}-size">Rough size</label><input id="${id}-size" name="size" type="text" placeholder="Fits in a hand"></div>
  </div>
  <div class="ticket__foot">
    <p>This opens your email app with the ticket filled in, so you can attach photos. Or write to <a href="mailto:info@seawolfcove.com">info@seawolfcove.com</a>.</p>
    <button class="btn btn--solid" type="submit"><span class="btn__roll"><span>Request a quote</span><span aria-hidden="true">Request a quote</span></span>${ICON.fin}</button>
    <p class="ticket__status" role="status" aria-live="polite"></p>
  </div>
</form>`;

const bag = () => `
<div class="bag" aria-hidden="true" role="dialog" aria-modal="true" aria-labelledby="bag-title">
  <div class="bag__scrim"></div>
  <div class="bag__panel">
    <div class="bag__head"><h2 id="bag-title">Your bag</h2><button class="icon-btn" type="button" data-bag-close aria-label="Close bag">${ICON.close}</button></div>
    <ul class="bag__list"></ul>
    <div class="bag__foot">
      <div class="bag__total"><span>Subtotal</span><span data-bag-total>$0.00</span></div>
      <p class="bag__fine">Shipping and any tax are added at checkout. Payments are handled securely by Stripe.</p>
      <p class="bag__error" role="alert"></p>
      <button class="btn btn--solid" type="button" data-checkout><span class="btn__roll"><span>Checkout</span><span aria-hidden="true">Checkout</span></span>${ICON.fin}</button>
    </div>
  </div>
</div>`;

const foot = (r) => `
<footer class="site-foot">
  <img src="${r}assets/brand/lockup.png" alt="Seawolf Cove" width="630" height="200">
  <nav aria-label="Footer"><a href="${r}custom.html#quote">Request a quote</a><a href="${r}shop.html">Shop</a><a href="${r}story.html">Our story</a><a href="${r}faq.html">Shipping and returns</a><a href="mailto:info@seawolfcove.com">info@seawolfcove.com</a><a href="${data.shop.etsy}" rel="noopener">Etsy shop</a></nav>
  <span>Built for you. Made to last.<br>Adrian, Michigan</span>
  <p class="site-foot__privacy" id="privacy"><strong>Privacy.</strong> Payments go through Stripe, so card details never touch this site. Your name, email and address are used only to fill and ship your order, and I never sell or share them. The quote form opens your own email app; this site doesn't store what you type. Your bag is saved only in your browser.${GA4_ID ? ` This site uses Google Analytics, which sets cookies, to count visits and see which pages are useful. It doesn't tell me who you are. You can opt out with <a href="https://tools.google.com/dlpage/gaoptout" rel="noopener">Google's opt-out add-on</a>.` : ""} Questions: <a href="mailto:info@seawolfcove.com">info@seawolfcove.com</a>.</p>
</footer>`;

const scripts = (r, extra = "") => `
<script src="${r}js/bag.js"></script>
<script src="${r}js/site.js"></script>
${extra}
</body>
</html>
`;

const ldBusiness = `<script type="application/ld+json">${JSON.stringify({
  "@context": "https://schema.org", "@type": "Store", name: "Seawolf Cove",
  description: "Custom design and 3D printing: replacement parts, brackets, adapters and prototypes, plus ready-made organizers, designed and printed in Adrian, Michigan.", email: "info@seawolfcove.com",
  address: { "@type": "PostalAddress", addressLocality: "Adrian", addressRegion: "MI", addressCountry: "US" },
  url: SITE, sameAs: [data.shop.etsy], slogan: "Your idea. Made real.",
})}</script>`;

/* ---------------------------------------------------------------- shop -- */
function card(p, i, r, tilt = false) {
  const cat = data.categories.find((c) => c.id === p.category);
  return `<a class="card" href="${r}product/${p.slug}.html" data-cat="${p.category}" data-price="${priceRange(p).min}" data-order="${i}">
    <div class="card__frame"${tilt ? ' data-sc-tilt="5"' : ""}>
      <span class="card__tag data">${cat.name}</span>
      <img src="${r}assets/products/${p.slug}/1-s.webp" alt="${esc(p.alts[0])}" width="640" height="640" loading="lazy">
      ${p.images[1] ? `<img src="${r}assets/products/${p.slug}/2-s.webp" alt="" width="640" height="640" loading="lazy">` : ""}
    </div>
    <div class="card__meta"><h3>${esc(p.name)}</h3><span class="price">${fromLabel(p)}</span></div>
    <p>${esc(p.fixes)}</p>
  </a>`;
}

const shopHtml = `${head({ title: "Shop the Cove", description: "Organizers, utility pieces, accessibility aids and custom prints, made to order in Adrian, Michigan. Secure checkout.", r: "", jsonld: ldBusiness })}
${nav("", "shop")}
<main id="main" class="sc-wrap page-top">
  <header class="page-head">
    <span class="data">Ready-made</span>
    <h1>The <span class="teal">shop</span></h1>
    <p>Designs I print to order and check before they ship. Need something that isn't here? <a href="custom.html#quote" style="color:var(--surf)">Request a quote</a>.</p>
  </header>
  <p class="data" data-cancel-note hidden role="status" style="margin-top:1.5rem">Checkout was cancelled. Your bag is still here.</p>
  <div class="filters" role="toolbar" aria-label="Filter by category">
    <button class="chip" type="button" data-filter="all" aria-pressed="true">All</button>
    ${data.categories.filter((c) => listed.some((p) => p.category === c.id)).map((c) => `<button class="chip" type="button" data-filter="${c.id}" aria-pressed="false">${c.name}</button>`).join("\n    ")}
    <label class="sort">Sort <select data-sort><option value="feat">Featured</option><option value="low">Price, low to high</option><option value="high">Price, high to low</option></select></label>
  </div>
  <p class="data" data-grid-status aria-live="polite" style="margin:0 0 1.2rem">${listed.length} items</p>
  <div class="grid" data-grid>
    ${listed.map((p, i) => card(p, i, "")).join("\n    ")}
  </div>
</main>
${bag()}
${foot("")}
<script src="scrollcraft.js"></script>
<script>ScrollCraft.mount(document.body);</script>
${scripts("", '<script src="js/shop.js"></script>')}`;

/* -------------------------------------------------------------- product -- */
function productPage(p) {
  const r = "../";
  const cat = data.categories.find((c) => c.id === p.category);
  const range = priceRange(p);
  const ld = `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.description.join(" "),
    image: p.images.map((_, i) => `${SITE}/assets/products/${p.slug}/${i + 1}.webp`), brand: { "@type": "Brand", name: "Seawolf Cove" },
    material: p.material, category: cat.name,
    offers: { "@type": "AggregateOffer", priceCurrency: "USD", lowPrice: (range.min / 100).toFixed(2), highPrice: (range.max / 100).toFixed(2), availability: "https://schema.org/InStock", seller: { "@type": "Organization", name: "Seawolf Cove" } },
  })}</script>`;
  const opts = p.options.map((o) => `
      <fieldset class="opt" data-key="${o.key}">
        <legend>${esc(o.label)}</legend>
        <div class="opt__vals">
          ${o.values.map((v, i) => `<label><input type="radio" name="${o.key}" value="${esc(v.value)}"${o.values.length === 1 || i === 0 ? " checked" : ""}><span>${esc(v.value)}${typeof v.price === "number" && o.values.some((x) => x.price !== v.price) ? ` · ${money(v.price)}` : ""}</span></label>`).join("\n          ")}
        </div>
      </fieldset>`).join("");
  const related = listed.filter((x) => x.category === p.category && x.slug !== p.slug).slice(0, 3);
  return `${head({ title: `${p.name} · Seawolf Cove`, description: `${p.fixes} ${fromLabel(p)}. Printed to order in Adrian, Michigan.`, r, jsonld: ld, ogImage: `assets/products/${p.slug}/1.webp` })}
${nav(r, "shop")}
<main id="main" class="sc-wrap page-top">
  <div class="pdp" data-pdp="${p.slug}">
    <div class="pdp__gallery">
      <div class="pdp__main"><img src="${r}assets/products/${p.slug}/1.webp" alt="${esc(p.alts[0])}" width="1400" height="1400"></div>
      ${p.images.length > 1 ? `<div class="pdp__thumbs" role="group" aria-label="Photos">
        ${p.images.map((_, i) => `<button type="button" aria-current="${i === 0}" data-full="${r}assets/products/${p.slug}/${i + 1}.webp" data-alt="${esc(p.alts[i] || p.name)}" aria-label="Show photo ${i + 1}: ${esc(p.alts[i] || p.name)}"><img src="${r}assets/products/${p.slug}/${i + 1}-s.webp" alt="" width="76" height="76" loading="lazy"></button>`).join("\n        ")}
      </div>` : ""}
    </div>
    <div class="pdp__info">
      <p class="pdp__crumb"><a href="${r}shop.html">Shop</a> / <a href="${r}shop.html?c=${p.category}">${cat.name}</a></p>
      <h1>${esc(p.name)}</h1>
      <p class="pdp__fixes">${esc(p.fixes)}</p>
      <div class="pdp__price" data-price data-from="${fromLabel(p)}" aria-live="polite">${fromLabel(p)}</div>
      <p class="pdp__ship">${p.freeShipping ? "Free US shipping." : "Ships from Adrian, MI."} ${p.custom ? "Final price is quoted and agreed before production." : "Printed to order and inspected before it ships."}</p>
      ${opts}
      ${p.hidden ? `<p class="buy__msg" role="status" style="margin:1.6rem 0 2rem">This piece isn't available right now. <a href="${r}shop.html" style="color:var(--surf)">See what's in the shop</a> or <a href="${r}custom.html#quote" style="color:var(--surf)">request a quote</a>.</p>` : ""}
      <div class="buy"${p.hidden ? " hidden" : ""}>
        <div class="qty" role="group" aria-label="Quantity"><button type="button" data-qty-dec aria-label="Decrease quantity">&minus;</button><output aria-live="polite">1</output><button type="button" data-qty-inc aria-label="Increase quantity">+</button></div>
        <button class="btn btn--solid" type="button" data-add><span class="btn__roll"><span>${p.custom ? "Start this project" : "Add to bag"}</span><span aria-hidden="true">${p.custom ? "Start this project" : "Add to bag"}</span></span>${ICON.fin}</button>
        <p class="buy__msg" role="status"></p>
      </div>
      <ul class="spec">${p.specs.map((s) => `<li>${esc(s)}</li>`).join("")}<li>Material: ${esc(p.material)}</li></ul>
      <div class="pdp__copy">${p.description.map((d) => `<p>${esc(d)}</p>`).join("")}
        ${p.notes.length ? `<ul class="pdp__notes">${p.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
        ${p.note ? `<p class="pdp__notes">${esc(p.note)}</p>` : ""}
        ${p.credit ? `<p class="credit">${p.creditUrl ? `<a href="${esc(p.creditUrl)}" rel="noopener">${esc(p.credit)}</a>` : esc(p.credit)}</p>` : ""}
      </div>
    </div>
  </div>
  ${related.length ? `<section aria-labelledby="more" style="padding-bottom:5rem">
    <h2 id="more" class="sc-display sc-display--md" style="margin-bottom:2rem">More ${cat.name.toLowerCase()}</h2>
    <div class="grid" style="padding-bottom:0">${related.map((x, i) => card(x, i, r)).join("")}</div>
  </section>` : ""}
</main>
${bag()}
${foot(r)}
<script src="${r}scrollcraft.js"></script>
<script>ScrollCraft.mount(document.body);</script>
${scripts(r, `<script src="${r}js/shop.js"></script>`)}`;
}

/* ------------------------------------------------------- simple pages -- */
function simple({ file, title, description, key, body, light = true }) {
  return [file, `${head({ title, description, r: "", jsonld: ldBusiness })}
${nav("", key)}
<main id="main" class="sc-wrap page-top" style="padding-bottom:6rem">
${body}
</main>
${bag()}
${foot("")}
<script src="scrollcraft.js"></script>
<script>ScrollCraft.mount(document.body);</script>
${scripts("")}`];
}

const customs = listed.filter((p) => p.custom);
const pages = [
  simple({ file: "custom.html", key: "custom", title: "Custom Prints", description: "Custom 3D design, STL printing and replacement parts, printed in PLA or PETG in Adrian, Michigan.",
    body: `<header class="page-head"><span class="data">Custom design + 3D printing</span><h1>Custom work.<br><span class="teal">Made real.</span></h1><p>Send a photo, a sketch, the broken part or your own STL file. I'll model it, print it in PLA or PETG, and ship it from my Michigan shop. You get a price before anything is made.</p></header>
<section id="quote" class="custom-quote" aria-labelledby="quote-h" style="margin-top:3.5rem;scroll-margin-top:calc(var(--nav-h) + 1.5rem)">
  <h2 id="quote-h" class="sc-display sc-display--md" style="margin:0 0 1.5rem">Start a work order</h2>
  ${quoteForm("", "quote")}
</section>
<section class="prose" aria-labelledby="how" style="margin-top:4rem">
  <h2 id="how">How it works</h2>
  <ol>
    <li><strong>Contact me.</strong> Send your idea, photos or sketches, and tell me what you need.</li>
    <li><strong>Get a quote.</strong> I review your request and send a custom quote. If you'd rather start straight away, the $10 project deposits below begin the job, and any extra is agreed with you before production.</li>
    <li><strong>Design and approve.</strong> I create the 3D model and send it to you for approval.</li>
    <li><strong>Print and check.</strong> Your part is printed and quality checked.</li>
    <li><strong>Pack and ship.</strong> Carefully packed and shipped to your door from Adrian, Michigan.</li>
  </ol>
  <p>Perfect for replacement parts, brackets and mounts, adapters, tools and fixtures, prototypes and organizers. Your ideas are kept private and never shared.</p>
</section>
<section aria-labelledby="deposits" style="margin-top:4rem">
  <h2 id="deposits" class="sc-display sc-display--md" style="margin:0 0 2rem">Or start with a deposit</h2>
  <div class="grid">${customs.map((p, i) => card(p, i, "")).join("")}</div>
</section>` }),
  simple({ file: "story.html", key: "story", title: "Our Story", description: "Practical prints, clever solutions, made in Michigan. Seawolf Cove designs and 3D prints useful things in Adrian, Michigan.",
    body: `<header class="page-head"><span class="data">Adrian, Michigan</span><h1>Practical prints.<br><span class="teal">Clever solutions.</span></h1><p>Made in Michigan.</p></header>
<div class="pdp" style="margin-top:3rem">
  <div class="pdp__main"><img src="assets/products/custom-design/2.webp" alt="The shop's printer at work on a purple wolf figure" width="1400" height="1400" loading="lazy"></div>
  <div class="prose">
    <p>Seawolf Cove is a small, Michigan-based shop creating practical, clever, and occasionally downright nerdy things designed to make everyday life a little easier.</p>
    <p>We design and 3D print our products ourselves, with a focus on useful organization, household solutions, accessibility, hobby gear, and everyday problem-solvers. If there's a better way to hold it, organize it, store it, mount it, or use it, we like figuring it out.</p>
    <p>Every product starts with an idea, gets designed and tested in-house, and is made to order right here in our workshop. We care about making things that aren't just cool to look at, but are actually useful, durable, and worth having.</p>
    <h2>A simple idea</h2>
    <p class="story__motto">Make useful things. Solve little problems. Keep creating.</p>
    <p>Designed. Tested. Printed in Michigan. Thanks for stopping by and supporting a small business.</p>
    <h2>Credited designers</h2>
    <p>A few pieces are printed from designs by independent designers, used with their licence and credited on each product page.</p>
    <ul>${data.products.filter((p) => p.credit).map((p) => `<li><a href="product/${p.slug}.html">${esc(p.name)}</a>: ${p.creditUrl ? `<a href="${esc(p.creditUrl)}" rel="noopener">${esc(p.credit)}</a>` : esc(p.credit)}</li>`).join("")}</ul>
    <h2>About the layer lines</h2>
    <p>Look close at anything we make and you'll see fine horizontal lines. That's each layer of the print, laid down one pass at a time. It's a normal part of 3D printing, and it's how you know it was made here.</p>
    <p style="display:flex;flex-wrap:wrap;gap:.8rem">${btn("Request a quote", "custom.html#quote", "btn--solid")}${btn("Shop ready-made", "shop.html", "btn--ghost")}</p>
  </div>
</div>` }),
  simple({ file: "faq.html", key: "faq", title: "Shipping and Returns", description: "Shipping, returns, materials and care for Seawolf Cove 3D printed goods.",
    body: `<header class="page-head"><h1>Questions</h1><p>Shipping, returns, materials and care.</p></header>
<div class="faq prose" style="margin-top:2.5rem">
  <details><summary>Where do orders ship from?</summary><p>Everything ships from Adrian, Michigan. We currently ship within the United States.</p></details>
  <details><summary>How long until it ships?</summary><p>Most pieces are printed to order and ship within a few business days. The pet piano riser takes 3 to 5 business days to make. Custom work is scheduled once we agree the details with you.</p></details>
  <details><summary>Can I return something?</summary><p>Yes. Returns and exchanges are accepted within 30 days. The buyer pays return shipping, and items must come back in their original condition.</p></details>
  <details><summary>What are the lines on the surface?</summary><p>Layer lines. 3D printing builds each piece one thin layer at a time, and minor lines are a normal characteristic of the process. They don't affect how anything works.</p></details>
  <details><summary>What is it made of?</summary><p>Most pieces are PLA. The bed bumper is flexible TPU with a neodymium magnet. Custom work can be PLA or PETG.</p></details>
  <details><summary>Can it go in the dishwasher or a hot car?</summary><p>Please don't. PLA can soften with high heat, so keep it out of dishwashers and very hot places.</p></details>
  <details><summary>Will colors match the photos exactly?</summary><p>Close, but colors can vary slightly between screens and filament batches.</p></details>
  <details><summary>How do I pay?</summary><p>Checkout is handled securely by Stripe. We never see or store your card details.</p></details>
</div>` }),
  simple({ file: "success.html", key: "", title: "Thank You", description: "Your Seawolf Cove order is in.", body: `<header class="page-head"><h1>Thank <span class="teal">you.</span></h1><p>Your order is in and a receipt is on its way to your email. We'll print it, check it, and ship it from Adrian. If you ordered custom work, we'll be in touch about the details.</p></header><p style="margin-top:2rem">${btn("Back to home", "index.html", "btn--solid")}</p>
<script>try{localStorage.removeItem("swc-bag-v1")}catch(e){}</script>` }),
];

await mkdir(path.join(root, "product"), { recursive: true });
await writeFile(path.join(root, "shop.html"), shopHtml);
for (const p of data.products) await writeFile(path.join(root, "product", `${p.slug}.html`), productPage(p));
for (const [file, html] of pages) await writeFile(path.join(root, file), html);

/* Etsy reviews, verbatim from data/products.json, one at a time in the
   Pack & ship act. Cue windows are spread evenly; only the last one holds. */
function reviewsHtml() {
  const rs = data.reviews.filter((r) => r.stars >= 4);
  const n = rs.length, step = 0.96 / n;
  const fmt = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", year: "numeric" });
  return rs.map((r, i) => {
    const p = data.products.find((x) => x.slug === r.product);
    const from = i === 0 ? 0 : +(i * step - 0.04).toFixed(2);
    const to = i === n - 1 ? 0.96 : +((i + 1) * step).toFixed(2);
    const cue = i === 0 ? `0 ${to} 0 0.25` : i === n - 1 ? `${from} ${to} 0.2 0.04` : `${from} ${to} 0.2 0.25`;
    return `<blockquote class="ship__q" data-sc-cue="${cue}"><p>${esc(r.text.trim().replace(/([^.!?])$/, "$1."))}</p><footer class="data">${esc(r.name)} · <a href="product/${p.slug}.html">${esc(p.name)}</a> · ${"★".repeat(r.stars)}<span class="sr-only"> ${r.stars} out of 5 stars</span> · ${fmt(r.date)}</footer></blockquote>`;
  }).join("\n        ");
}

/* home: src/index.html with partials */
const src = await readFile(path.join(root, "src/index.html"), "utf8");
const home = src
  .replace("<!--@HEAD-->", head({ title: "Seawolf Cove", description: "3D printed organizers, everyday fixes and easy-grip tools designed and made in Adrian, Michigan, plus custom work: send a photo, a sketch or the broken part and I'll make it.", r: "", extraCss: '<link rel="stylesheet" href="css/home.css">', jsonld: ldBusiness }))
  .replace("<!--@NAV-->", nav("", "home"))
  .replace("<!--@BAG-->", bag())
  .replace("<!--@SCRIPTS-->", scripts(""))
  .replace(/<!--@CARD:([a-z-]+)-->/g, (_, slug) => { const p = listed.find((x) => x.slug === slug); return p ? card(p, 0, "", true) : ""; })
  .replace("<!--@QUOTE-->", quoteForm("", "home"))
  .replace("<footer-slot></footer-slot>", foot(""))
  .replace("<!--@REVIEWS-->", reviewsHtml())
  .replace(/<!--@PRICE:([a-z-]+)-->/g, (_, slug) => fromLabel(data.products.find((p) => p.slug === slug)))
  .replace(/<!--@BTN:([^|]+)\|([^|]+)\|([^>]*)-->/g, (_, label, href, cls) => btn(label, href, cls));
await writeFile(path.join(root, "index.html"), home);
console.log(`built index, shop, ${data.products.length} product pages, ${pages.length} pages`);
