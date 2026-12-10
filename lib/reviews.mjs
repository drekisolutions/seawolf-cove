// Product and shop reviews. New reviews wait for the owner to approve them in the dashboard.
// GET  /api/reviews?slug=storage-jars  -> approved reviews (slug omitted: shop-wide), with photo links
//      &limit=3 returns only the newest few (default and maximum 50)
// POST /api/reviews { slug?, name | first_name + last_initial, email?, rating, title?, body,
//                     photos: [{ name, size, type }], website (honeypot), t }
//   -> { ok, uploads: [{ name, url }] }
// The browser then PUTs each photo straight to private Supabase Storage with its one-time URL.
import { randomUUID } from "node:crypto";
import { supabase, upsertCustomer, json, unavailable } from "./supabase.mjs";
import { getProduct } from "./catalog.mjs";

export const REVIEW_BUCKET = "review-photos";
export const MAX_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_EXT = /\.(jpe?g|png|webp)$/i;
const PHOTO_LINK_SECONDS = 6 * 3600;

const str = (v, max) => String(v ?? "").trim().slice(0, max);
const safeName = (name) => str(name, 80).replace(/[^\w.\-]+/g, "_").replace(/^_+/, "") || "photo.jpg";
// PostgREST says 42703 (or PGRST204 on insert) when a column isn't there yet, i.e. migration 0004 hasn't been run.
const missingColumn = (err) => err?.code === "42703" || err?.code === "PGRST204";

/** "Sarah" + "m" -> "Sarah M." Letters only, so a review can't carry a link or a full surname by accident. */
export function displayName(first, initial) {
  const f = str(first, 40).replace(/\s+/g, " ");
  const i = str(initial, 4);
  if (!/^\p{L}[\p{L}\p{M}'’.\- ]*$/u.test(f)) return { error: "Please add your first name (letters only)." };
  if (!/^\p{L}\.?$/u.test(i)) return { error: "Please add the first letter of your last name." };
  return { name: `${f} ${i[0].toLocaleUpperCase()}.` };
}

async function withPhotoLinks(db, rows) {
  const paths = rows.flatMap((r) => r.photos || []);
  let links = new Map();
  if (paths.length) {
    try { links = await db.signedDownloads(REVIEW_BUCKET, paths, PHOTO_LINK_SECONDS); }
    catch (err) { console.error("review photo links failed", err.message); }
  }
  return rows.map((r) => ({ ...r, photos: (r.photos || []).map((p) => links.get(p)).filter(Boolean) }));
}

export async function GET(request, env = process.env) {
  const db = supabase(env);
  if (!db) return json(200, { reviews: [] });
  const params = new URL(request.url).searchParams;
  const slug = params.get("slug");
  const asked = Number.parseInt(params.get("limit"), 10);
  const limit = asked > 0 ? Math.min(asked, 50) : 50; // ?limit=3 keeps the home page light; anything else means 50
  const query = { select: "name,rating,title,body,owner_reply,created_at,product_slug,photos", status: "eq.approved", order: "created_at.desc", limit: String(limit) };
  if (slug) query.product_slug = `eq.${slug}`;
  try {
    let rows;
    try { rows = await db.select("reviews", query); }
    catch (err) {
      if (!missingColumn(err)) throw err;
      rows = await db.select("reviews", { ...query, select: query.select.replace(",photos", "") }); // before migration 0004
    }
    const reviews = await withPhotoLinks(db, rows);
    return new Response(JSON.stringify({ reviews }), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch (err) {
    console.error("reviews read failed", err.message);
    return json(200, { reviews: [] });
  }
}

export async function POST(request, env = process.env) {
  let b;
  try { b = await request.json(); } catch { return json(400, { error: "Please try again." }); }
  if (b.website || (Number(b.t) > 0 && Number(b.t) < 2500)) return json(200, { ok: true, uploads: [] });
  const slug = b.slug ? str(b.slug, 80) : null;
  if (slug && !getProduct(slug)) return json(400, { error: "Unknown product." });
  const rating = Number.parseInt(b.rating, 10);
  const r = { name: str(b.name, 80), email: str(b.email, 200).toLowerCase(), title: str(b.title, 120) || null, body: str(b.body, 3000) };
  if (b.first_name !== undefined || b.last_initial !== undefined) {
    const n = displayName(b.first_name, b.last_initial);
    if (n.error) return json(400, { error: n.error });
    r.name = n.name;
  }
  if (!r.name) return json(400, { error: "Please add your name." });
  if (!(rating >= 1 && rating <= 5)) return json(400, { error: "Please choose a star rating." });
  if (r.body.length < 10) return json(400, { error: "Please write a sentence or two." });
  if (r.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) return json(400, { error: "Please check your email address." });
  const photos = Array.isArray(b.photos) ? b.photos : [];
  if (photos.length > MAX_PHOTOS) return json(400, { error: `Please add up to ${MAX_PHOTOS} photos.` });
  for (const p of photos) {
    if (!PHOTO_EXT.test(String(p?.name || ""))) return json(400, { error: "Photos need to be JPG, PNG or WebP." });
    if (!(Number(p.size) > 0) || Number(p.size) > MAX_PHOTO_BYTES) return json(400, { error: "One of your photos is too large. Please try a smaller one." });
  }
  const db = supabase(env);
  if (!db) return unavailable();
  try {
    const customer = r.email ? await upsertCustomer(db, { email: r.email, name: r.name }) : null;
    const id = randomUUID();
    const paths = photos.map((p, i) => `${id}/${i + 1}-${safeName(p.name)}`);
    const row = { id, product_slug: slug, customer_id: customer?.id ?? null, name: r.name, rating, title: r.title, body: r.body, status: "pending" };
    if (paths.length) row.photos = paths;
    await db.insert("reviews", row);
    // The review is saved now, so a photo link that can't be made must not turn this into an error
    // (the customer would resend and we'd get a duplicate). A null url tells the page that photo didn't go.
    const uploads = [];
    for (const [i, path] of paths.entries()) {
      let url = null;
      try { url = await db.signedUpload(path, REVIEW_BUCKET); } catch (err) { console.error("review photo link failed", err.message); }
      uploads.push({ name: str(photos[i].name, 120), url });
    }
    return json(200, { ok: true, uploads });
  } catch (err) {
    console.error("review failed", err.message);
    if (missingColumn(err)) return json(502, { error: "Photos aren't switched on yet. Please send your review without photos, or email them to us." });
    return json(502, { error: "We couldn't save your review just now. Please try again." });
  }
}
