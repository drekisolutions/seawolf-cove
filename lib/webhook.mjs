// Stripe webhook: turns a paid Checkout Session into an order in the database.
// POST /api/stripe-webhook   (Stripe dashboard -> Developers -> Webhooks, event checkout.session.completed)
// Env: STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET (whsec_...), SUPABASE_URL, SUPABASE_SECRET_KEY
import { createHmac, timingSafeEqual } from "node:crypto";
import { supabase, upsertCustomer, json } from "./supabase.mjs";

const TOLERANCE_S = 300;

export function verifyStripe(raw, header, secret, now = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.split("=")).filter((p) => p.length === 2).map(([k, v]) => [k, v]));
  const sigs = header.split(",").filter((kv) => kv.startsWith("v1=")).map((kv) => kv.slice(3));
  const t = Number(parts.t);
  if (!t || Math.abs(now - t) > TOLERANCE_S || !sigs.length) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex"));
  return sigs.some((s) => { const b = Buffer.from(s); return b.length === expected.length && timingSafeEqual(b, expected); });
}

async function stripeGet(path, env) {
  const res = await fetch(`https://api.stripe.com/v1${path}`, { headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` } });
  const out = await res.json();
  if (!res.ok) throw new Error(`stripe ${path}: ${out?.error?.message}`);
  return out;
}

export async function recordOrder(db, s, lineItems) {
  const email = s.customer_details?.email || s.customer_email;
  const customer = email ? await upsertCustomer(db, { email, name: s.customer_details?.name, phone: s.customer_details?.phone }) : null;
  const quoteId = s.metadata?.kind === "quote" ? s.metadata.quote_id : null;
  const ship = s.collected_information?.shipping_details || s.shipping_details || null;
  const note = (s.custom_fields || []).map((f) => f.text?.value).filter(Boolean).join(" | ") || null;
  const t = s.total_details || {};
  const [order] = await db.insert("orders", {
    customer_id: customer?.id ?? null, quote_id: quoteId, source: quoteId ? "quote" : "website", status: "paid",
    stripe_session_id: s.id, stripe_payment_intent: typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null,
    currency: s.currency || "usd", subtotal_cents: s.amount_subtotal ?? 0, shipping_cents: t.amount_shipping ?? 0,
    tax_cents: t.amount_tax ?? 0, discount_cents: t.amount_discount ?? 0, total_cents: s.amount_total ?? 0,
    ship_name: ship?.name ?? null, ship_address: ship?.address ?? null, customer_note: note,
  }, { upsertOn: "stripe_session_id", ignoreDuplicates: true });
  if (!order) return null; // already recorded
  const items = lineItems.map((li) => {
    const meta = li.price?.product?.metadata || {};
    const opts = {};
    for (const pair of String(meta.options || "").split(", ").filter(Boolean)) { const [k, ...v] = pair.split(": "); opts[k] = v.join(": "); }
    return { order_id: order.id, product_slug: meta.slug || null, name: li.description || li.price?.product?.name || "Item", options: opts,
      qty: li.quantity || 1, unit_cents: li.price?.unit_amount ?? 0, line_cents: li.amount_subtotal ?? 0 };
  });
  if (items.length) await db.insert("order_items", items);
  await db.insert("order_events", { order_id: order.id, status: "paid", message: "Payment received. Thank you!" });
  if (quoteId) await db.update("quotes", { id: `eq.${quoteId}` }, { status: "converted", order_id: order.id });
  return order;
}

export async function POST(request, env = process.env) {
  const raw = await request.text();
  if (!verifyStripe(raw, request.headers.get("stripe-signature"), env.STRIPE_WEBHOOK_SECRET)) return json(400, { error: "bad signature" });
  const event = JSON.parse(raw);
  const db = supabase(env);
  if (!db || !env.STRIPE_SECRET_KEY) return json(503, { error: "not configured" }); // Stripe retries later

  const [fresh] = await db.insert("stripe_events", { id: event.id, type: event.type }, { upsertOn: "id", ignoreDuplicates: true });
  if (!fresh) return json(200, { duplicate: true });
  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const s = event.data.object;
      if (s.payment_status === "paid" || s.payment_status === "no_payment_required") {
        const li = await stripeGet(`/checkout/sessions/${s.id}/line_items?limit=100&expand[]=data.price.product`, env);
        await recordOrder(db, s, li.data);
      }
    }
    return json(200, { received: true });
  } catch (err) {
    console.error("webhook failed", err.message);
    await db.remove("stripe_events", { id: `eq.${event.id}` }).catch(() => {}); // let Stripe's retry try again
    return json(500, { error: "failed" });
  }
}
