// Creates a Stripe Checkout Session with plain fetch (no SDK dependency).
// Env:
//   STRIPE_SECRET_KEY         sk_test_... while testing, sk_live_... in production
//   SITE_URL                  public origin, e.g. https://seawolfcove.com
//   STANDARD_SHIPPING_CENTS   flat US shipping for physical items (owner to confirm)
//   STRIPE_AUTOMATIC_TAX      "true" to let Stripe Tax calculate sales tax
import { resolveLine, MAX_LINES } from "./catalog.mjs";

const SHIP_COUNTRIES = ["US"];

export function form(obj, prefix = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") form(v, key, out);
    else out.append(key, String(v));
  }
  return out;
}

export async function createCheckoutSession(body, env = process.env) {
  const secret = env.STRIPE_SECRET_KEY;
  if (!secret) {
    console.error("STRIPE_SECRET_KEY is not set: checkout is disabled");
    return { status: 503, json: { error: "Online checkout is being set up. Please try again soon." } };
  }

  const items = Array.isArray(body?.items) ? body.items : [];
  if (items.length === 0) return { status: 400, json: { error: "Your bag is empty." } };
  if (items.length > MAX_LINES) return { status: 400, json: { error: `Please keep it to ${MAX_LINES} different items per order.` } };

  let lines;
  try {
    lines = items.map(resolveLine);
  } catch (err) {
    return { status: 400, json: { error: err.message } };
  }

  const site = (env.SITE_URL || "http://localhost:4600").replace(/\/$/, "");
  const publicImages = site.startsWith("https://");
  const hasCustom = lines.some((l) => l.product.custom);
  const needsPaidShipping = lines.some((l) => !l.product.freeShipping);
  const shippingCents = Number.parseInt(env.STANDARD_SHIPPING_CENTS || "500", 10);

  const params = {
    mode: "payment",
    success_url: `${site}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/shop?checkout=cancelled`,
    billing_address_collection: "auto",
    phone_number_collection: { enabled: "true" },
    allow_promotion_codes: "true",
    shipping_address_collection: { allowed_countries: SHIP_COUNTRIES },
    shipping_options: [
      {
        shipping_rate_data: {
          type: "fixed_amount",
          display_name: needsPaidShipping ? "Standard shipping from Adrian, MI" : "Free shipping",
          fixed_amount: { amount: needsPaidShipping ? shippingCents : 0, currency: "usd" },
          delivery_estimate: { minimum: { unit: "business_day", value: 3 }, maximum: { unit: "business_day", value: 10 } },
        },
      },
    ],
    line_items: lines.map((l) => ({
      quantity: l.qty,
      price_data: {
        currency: "usd",
        unit_amount: l.unitAmount,
        product_data: {
          name: l.product.name,
          description: l.label || l.product.fixes,
          images: publicImages ? { 0: `${site}/assets/products/${l.product.slug}/1.webp` } : undefined,
          metadata: { slug: l.product.slug, options: l.label.slice(0, 450) },
        },
      },
    })),
    custom_fields: [
      hasCustom
        ? { key: "project", label: { type: "custom", custom: "Describe your project" }, type: "text", text: { maximum_length: 255 }, optional: "false" }
        : { key: "note", label: { type: "custom", custom: "Order note (mixed colors, gifts)" }, type: "text", text: { maximum_length: 255 }, optional: "true" },
    ],
    metadata: { source: "seawolfcove.com", kind: "shop" },
  };
  if (String(env.STRIPE_AUTOMATIC_TAX).toLowerCase() === "true") params.automatic_tax = { enabled: "true" };

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form(params),
  });
  const json = await res.json();
  if (!res.ok) {
    console.error("stripe error", json?.error?.message);
    return { status: 502, json: { error: "We couldn't start checkout. Please try again in a moment." } };
  }
  return { status: 200, json: { url: json.url } };
}
