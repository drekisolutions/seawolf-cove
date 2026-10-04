// Keeps data/products.json in step with the Etsy shop.
//
//   ETSY_API_KEY=<keystring> ETSY_SHARED_SECRET=<secret> node tools/etsy-sync.mjs
//   node tools/etsy-sync.mjs --fixture lab/etsy-fixture.json   (offline test)
//   add --dry-run to print what would change without writing
//
// What it does:
// - A new active Etsy listing becomes a new product: name, price, variation
//   options and prices, description, photos, and category from the Etsy shop
//   section. It is marked "source": "etsy-sync" so it can be told apart.
// - A product whose listing is no longer active on Etsy (sold out, expired,
//   deactivated) is hidden on the site so it can't be bought. It comes back
//   automatically when the listing is active again.
// - Products already on the site are never rewritten. Their copy, options and
//   prices were edited by hand; if Etsy's price differs, the run reports it.
// - Custom-work listings (the "Custom" section) are left alone: those are
//   quote-first services handled by hand.
//
// After a run with changes: node tools/fetch-images.mjs && node tools/build-pages.mjs
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FILE = path.join(root, "data/products.json");
const args = process.argv.slice(2);
const DRY = args.includes("--dry-run");
const fixtureArg = args.indexOf("--fixture");
const FIXTURE = fixtureArg >= 0 ? path.resolve(args[fixtureArg + 1]) : null;
const SHOP = process.env.ETSY_SHOP || "SeaWolfCove";
const API = "https://openapi.etsy.com/v3/application";

const data = JSON.parse(await readFile(FILE, "utf8"));

/* ------------------------------------------------------------- etsy io --- */
async function etsy(pathname) {
  const key = process.env.ETSY_API_KEY, secret = process.env.ETSY_SHARED_SECRET;
  if (!key || !secret) throw new Error("Set ETSY_API_KEY and ETSY_SHARED_SECRET (from etsy.com/developers/your-apps).");
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(API + pathname, { headers: { "x-api-key": `${key}:${secret}`, accept: "application/json" } });
    if (res.status === 429) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    if (!res.ok) throw new Error(`Etsy ${res.status} on ${pathname}: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  }
  throw new Error(`Etsy kept rate-limiting ${pathname}`);
}

async function loadShop() {
  if (FIXTURE) return JSON.parse(await readFile(FIXTURE, "utf8"));
  const shops = await etsy(`/shops?shop_name=${encodeURIComponent(SHOP)}`);
  const shop = (shops.results || []).find((s) => s.shop_name.toLowerCase() === SHOP.toLowerCase());
  if (!shop) throw new Error(`Etsy shop ${SHOP} not found`);
  const sections = (await etsy(`/shops/${shop.shop_id}/sections`)).results || [];
  const active = [];
  for (let offset = 0; ; offset += 100) {
    const page = await etsy(`/shops/${shop.shop_id}/listings/active?limit=100&offset=${offset}`);
    active.push(...(page.results || []));
    if (active.length >= page.count || !(page.results || []).length) break;
  }
  /* full records with photos and variations, 100 at a time */
  const listings = [];
  for (let i = 0; i < active.length; i += 100) {
    const ids = active.slice(i, i + 100).map((l) => l.listing_id).join(",");
    const batch = await etsy(`/listings/batch?listing_ids=${ids}&includes=Images,Inventory`);
    listings.push(...(batch.results || []));
  }
  return { shop_id: shop.shop_id, sections, listings };
}

/* ------------------------------------------------------------- mapping --- */
const slugify = (s) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 48).replace(/-$/, "");
const decode = (s) => String(s || "").replace(/&#39;|&#039;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const cents = (m) => Math.round((m.amount / m.divisor) * 100);

/* Etsy titles are keyword lists: "Key Turner Aid for Arthritis | Easy Grip ...". Keep the first phrase. */
function shortName(title) {
  const first = decode(title).split(/\s[|–—-]\s|,\s/)[0].trim();
  return first.length > 64 ? first.slice(0, 61).replace(/\s\S*$/, "") : first;
}

/* Etsy descriptions: paragraphs separated by blank lines, often with emoji
   bullets and a long tail of policy text. Keep the opening paragraphs. */
function paragraphs(text) {
  const clean = (l) => l.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "").replace(/^[\s•\-*✔✅➤►▪·]+/u, "").replace(/\s{2,}/g, " ").trim();
  /* bullet lines become sentences rather than running together */
  return decode(text).split(/\n\s*\n/)
    .map((p) => p.split(/\n/).map(clean).filter(Boolean).map((l) => (/[.!?:]$/.test(l) ? l : l + ".")).join(" "))
    .filter((p) => p.length > 20).slice(0, 4);
}
function firstSentence(paras, fallback) {
  const s = (paras[0] || fallback).match(/^.{20,180}?[.!?](\s|$)/);
  return (s ? s[0] : (paras[0] || fallback).slice(0, 160)).trim();
}

/* "https://i.etsystatic.com/16610958/r/il/c5aa6d/8153760079/il_fullxfull.8153760079_tly4.jpg" -> "c5aa6d/8153760079_tly4" */
function imageRef(url) {
  const m = String(url).match(/\/il\/([0-9a-f]+)\/(\d+)\/il_[^.]+\.(\d+_[a-z0-9]+)\./i);
  return m ? `${m[1]}/${m[3]}` : null;
}

/* Variations -> the site's options model (see lib/catalog.mjs). Returns
   { options, basePrice?, priceMatrix? } or null when the listing can't be
   priced safely (then it is skipped and reported, never guessed). */
function optionsFrom(listing) {
  const inv = listing.inventory;
  const live = (inv?.products || []).filter((p) => !p.is_deleted && (p.offerings || []).some((o) => o.is_enabled && !o.is_deleted && o.quantity > 0));
  if (!inv || !live.length) {
    if (listing.has_variations) return null;
    return { options: [], basePrice: cents(listing.price) };
  }
  const props = [];
  for (const p of live) for (const pv of p.property_values || []) {
    let prop = props.find((x) => x.id === pv.property_id);
    if (!prop) props.push(prop = { id: pv.property_id, label: decode(pv.property_name), values: [] });
    const v = decode((pv.values || [])[0] ?? "");
    if (v && !prop.values.includes(v)) prop.values.push(v);
  }
  const priceOf = (p) => cents(p.offerings.find((o) => o.is_enabled && !o.is_deleted).price);
  if (!props.length) return { options: [], basePrice: priceOf(live[0]) };

  const keyOf = (p) => props.map((prop) => decode((p.property_values.find((pv) => pv.property_id === prop.id)?.values || [])[0] ?? "")).join("|");
  const prices = new Map(live.map((p) => [keyOf(p), priceOf(p)]));
  const distinct = new Set(prices.values());
  const options = props.map((prop) => ({ key: slugify(prop.label) || `opt${prop.id}`, label: prop.label, values: prop.values.map((value) => ({ value })) }));
  if (distinct.size === 1) return { options, basePrice: [...distinct][0] };
  if (props.length === 1) {
    options[0].values.forEach((v) => { v.price = prices.get(v.value); });
    return { options };
  }
  /* price depends on a combination: every combination must exist, or we can't sell it safely */
  const combos = props.reduce((acc, prop) => acc.flatMap((a) => prop.values.map((v) => [...a, v])), [[]]).map((c) => c.join("|"));
  if (!combos.every((c) => prices.has(c))) return null;
  return { options, priceMatrix: Object.fromEntries(combos.map((c) => [c, prices.get(c)])) };
}

function categoryFor(listing, sections) {
  const sec = sections.find((s) => s.shop_section_id === listing.shop_section_id);
  if (!sec) return "utility";
  const title = decode(sec.title).trim();
  const id = slugify(title);
  if (!data.categories.some((c) => c.id === id)) data.categories.push({ id, name: title, line: "" });
  return id;
}

function toProduct(listing, sections) {
  const priced = optionsFrom(listing);
  if (!priced) return { skip: "variation prices could not be read" };
  const name = shortName(listing.title);
  let slug = slugify(name) || `listing-${listing.listing_id}`;
  while (data.products.some((p) => p.slug === slug)) slug += "-2";
  const imgs = [...(listing.images || [])].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0)).slice(0, 8);
  const refs = imgs.map((i) => imageRef(i.url_fullxfull || i.url_570xN)).filter(Boolean);
  if (!refs.length) return { skip: "no photos" };
  const paras = paragraphs(listing.description);
  const category = categoryFor(listing, sections);
  return {
    product: {
      slug, id: listing.listing_id, category, name,
      fixes: firstSentence(paras, name),
      etsy: `https://www.etsy.com/listing/${listing.listing_id}`,
      material: (listing.materials || []).map(decode).join(", ") || "PLA",
      specs: [], description: paras.length ? paras : [name], notes: [],
      options: priced.options,
      ...(priced.basePrice ? { basePrice: priced.basePrice } : {}),
      ...(priced.priceMatrix ? { priceMatrix: priced.priceMatrix } : {}),
      freeShipping: false,
      images: refs,
      alts: imgs.map((i) => decode(i.alt_text || "").trim() || name),
      source: "etsy-sync", syncedAt: new Date().toISOString().slice(0, 10),
    },
  };
}

/* ---------------------------------------------------------------- run ---- */
const { sections = [], listings = [] } = await loadShop();
const byId = new Map(listings.map((l) => [l.listing_id, l]));
const report = { added: [], hidden: [], restored: [], skipped: [], priceDrift: [] };

for (const l of listings) {
  if (data.products.some((p) => p.id === l.listing_id)) continue;
  const sec = sections.find((s) => s.shop_section_id === l.shop_section_id);
  if (sec && /custom/i.test(sec.title)) { report.skipped.push(`${shortName(l.title)} (custom work, add by hand)`); continue; }
  const r = toProduct(l, sections);
  if (r.skip) { report.skipped.push(`${shortName(l.title)} (${r.skip})`); continue; }
  data.products.push(r.product);
  report.added.push(`${r.product.name} -> /product/${r.product.slug}.html`);
}

for (const p of data.products) {
  if (!p.id) continue;
  const live = byId.get(p.id);
  if (!live && !p.hidden && !p.custom) { p.hidden = true; report.hidden.push(p.name); }
  else if (live && p.hidden) { delete p.hidden; report.restored.push(p.name); }
  if (live && !p.custom && typeof p.basePrice === "number" && !p.options.some((o) => o.values.some((v) => typeof v.price === "number")) && !p.priceMatrix) {
    const etsyPrice = cents(live.price);
    if (etsyPrice !== p.basePrice) report.priceDrift.push(`${p.name}: site $${(p.basePrice / 100).toFixed(2)}, Etsy $${(etsyPrice / 100).toFixed(2)}`);
  }
}

const changed = report.added.length || report.hidden.length || report.restored.length;
for (const [k, v] of Object.entries(report)) if (v.length) console.log(`${k}:\n  ${v.join("\n  ")}`);
if (!changed) console.log("No product changes.");
if (changed && !DRY) {
  await writeFile(FILE, JSON.stringify(data, null, 2) + "\n");
  console.log("data/products.json updated");
}
/* GitHub Actions reads this to decide whether to rebuild and commit */
if (process.env.GITHUB_OUTPUT) await writeFile(process.env.GITHUB_OUTPUT, `changed=${changed && !DRY ? "true" : "false"}\n`, { flag: "a" });
