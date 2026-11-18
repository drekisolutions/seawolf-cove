// Product reviews. New reviews wait for the owner to approve them in the dashboard.
// GET  /api/reviews?slug=storage-jars  -> approved reviews (slug omitted: shop-wide)
// POST /api/reviews { slug, name, email, rating, title, body, website (honeypot), t }
import { supabase, upsertCustomer, json, unavailable } from "./supabase.mjs";
import { getProduct } from "./catalog.mjs";

const str = (v, max) => String(v ?? "").trim().slice(0, max);

export async function GET(request, env = process.env) {
  const db = supabase(env);
  if (!db) return json(200, { reviews: [] });
  const slug = new URL(request.url).searchParams.get("slug");
  const query = { select: "name,rating,title,body,owner_reply,created_at,product_slug", status: "eq.approved", order: "created_at.desc", limit: "50" };
  if (slug) query.product_slug = `eq.${slug}`;
  try {
    const reviews = await db.select("reviews", query);
    return new Response(JSON.stringify({ reviews }), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60, s-maxage=300" } });
  } catch (err) {
    console.error("reviews read failed", err.message);
    return json(200, { reviews: [] });
  }
}

export async function POST(request, env = process.env) {
  let b;
  try { b = await request.json(); } catch { return json(400, { error: "Please try again." }); }
  if (b.website || (Number(b.t) > 0 && Number(b.t) < 2500)) return json(200, { ok: true });
  const slug = b.slug ? str(b.slug, 80) : null;
  if (slug && !getProduct(slug)) return json(400, { error: "Unknown product." });
  const rating = Number.parseInt(b.rating, 10);
  const r = { name: str(b.name, 80), email: str(b.email, 200).toLowerCase(), title: str(b.title, 120) || null, body: str(b.body, 3000) };
  if (!r.name) return json(400, { error: "Please add your name." });
  if (!(rating >= 1 && rating <= 5)) return json(400, { error: "Please choose a star rating." });
  if (r.body.length < 10) return json(400, { error: "Please write a sentence or two." });
  if (r.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email)) return json(400, { error: "Please check your email address." });
  const db = supabase(env);
  if (!db) return unavailable();
  try {
    const customer = r.email ? await upsertCustomer(db, { email: r.email, name: r.name }) : null;
    await db.insert("reviews", { product_slug: slug, customer_id: customer?.id ?? null, name: r.name, rating, title: r.title, body: r.body, status: "pending" });
    return json(200, { ok: true });
  } catch (err) {
    console.error("review failed", err.message);
    return json(502, { error: "We couldn't save your review just now. Please try again." });
  }
}
