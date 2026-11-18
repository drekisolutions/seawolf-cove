// Customer approval of a quote. The link is /approve?t=<approval_token>; the token is the only key.
// GET  /api/approve?t=TOKEN               -> the quote as the customer should see it
// POST /api/approve { t, action, note }   action: "approve" | "decline" | "pay"
// A quote is only approvable once the owner has priced it (status "quoted") and it hasn't expired.
// Nothing confirms itself: the owner sets the price, the customer says yes, then pays.
import { supabase, json, unavailable } from "./supabase.mjs";
import { form } from "./checkout.mjs";

const TOKEN = /^[a-f0-9]{48}$/;
const FIELDS = "id,number,status,project_type,idea,quantity,material,color,needed_by,quoted_cents,shipping_cents,quote_message,lead_time,quoted_at,expires_at,approved_at,declined_at,order_id,customer:customers(email,name)";

function view(q) {
  const expired = q.status === "quoted" && q.expires_at && new Date(q.expires_at) < new Date();
  return {
    number: q.number, status: expired ? "expired" : q.status, projectType: q.project_type, idea: q.idea,
    quantity: q.quantity, material: q.material, color: q.color, neededBy: q.needed_by,
    priceCents: q.quoted_cents, shippingCents: q.shipping_cents ?? 0, message: q.quote_message, leadTime: q.lead_time,
    quotedAt: q.quoted_at, expiresAt: q.expires_at, approvedAt: q.approved_at, paid: Boolean(q.order_id),
    name: q.customer?.name || "",
  };
}

async function load(db, t) {
  if (!TOKEN.test(t || "")) return null;
  return db.one("quotes", { select: FIELDS, approval_token: `eq.${t}` });
}

async function paymentLink(q, t, env) {
  if (!env.STRIPE_SECRET_KEY || !Number.isInteger(q.quoted_cents) || q.quoted_cents <= 0) return null;
  const site = (env.SITE_URL || "http://localhost:4600").replace(/\/$/, "");
  const params = {
    mode: "payment",
    customer_email: q.customer?.email,
    success_url: `${site}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${site}/approve?t=${t}`,
    phone_number_collection: { enabled: "true" },
    shipping_address_collection: { allowed_countries: ["US"] },
    shipping_options: [{ shipping_rate_data: { type: "fixed_amount", display_name: q.shipping_cents ? "Shipping from Adrian, MI" : "Free shipping",
      fixed_amount: { amount: q.shipping_cents || 0, currency: "usd" } } }],
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: q.quoted_cents,
      product_data: { name: `Custom project ${q.number}`, description: `${q.project_type}${q.quantity > 1 ? `, quantity ${q.quantity}` : ""}`.slice(0, 300), metadata: { quote: q.number } } } }],
    metadata: { source: "seawolfcove.com", kind: "quote", quote_id: q.id, quote_number: q.number },
  };
  if (String(env.STRIPE_AUTOMATIC_TAX).toLowerCase() === "true") params.automatic_tax = { enabled: "true" };
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST", headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" }, body: form(params),
  });
  const out = await res.json();
  if (!res.ok) { console.error("stripe error", out?.error?.message); return null; }
  return out.url;
}

export async function GET(request, env = process.env) {
  const db = supabase(env);
  if (!db) return unavailable();
  const q = await load(db, new URL(request.url).searchParams.get("t"));
  if (!q) return json(404, { error: "We couldn't find that quote. Check the link in your email, or contact us." });
  return json(200, { quote: view(q), canPay: Boolean(env.STRIPE_SECRET_KEY) });
}

export async function POST(request, env = process.env) {
  const db = supabase(env);
  if (!db) return unavailable();
  let b;
  try { b = await request.json(); } catch { return json(400, { error: "Please try again." }); }
  const q = await load(db, b.t);
  if (!q) return json(404, { error: "We couldn't find that quote." });
  const v = view(q);
  const note = String(b.note || "").trim().slice(0, 2000);

  if (b.action === "decline") {
    if (!["quoted", "expired"].includes(v.status)) return json(409, { error: "This quote can't be declined now." });
    await db.update("quotes", { id: `eq.${q.id}` }, { status: "declined", declined_at: new Date().toISOString() });
    await db.insert("quote_messages", { quote_id: q.id, author: "customer", body: note ? `Declined the quote: ${note}` : "Declined the quote." });
    return json(200, { quote: { ...v, status: "declined" } });
  }

  if (b.action === "approve" || b.action === "pay") {
    if (v.status === "expired") return json(409, { error: "This quote has expired. Reply to us and we'll refresh it." });
    if (b.action === "approve") {
      if (v.status !== "quoted") return json(409, { error: v.status === "approved" ? "You've already approved this quote." : "This quote isn't ready to approve yet." });
      await db.update("quotes", { id: `eq.${q.id}` }, { status: "approved", approved_at: new Date().toISOString() });
      await db.insert("quote_messages", { quote_id: q.id, author: "customer", body: note ? `Approved the quote: ${note}` : "Approved the quote." });
      q.status = "approved";
    } else if (v.status !== "approved" || v.paid) {
      return json(409, { error: "This quote isn't waiting for payment." });
    }
    const url = await paymentLink(q, b.t, env);
    return json(200, { quote: { ...v, status: "approved", approvedAt: v.approvedAt || new Date().toISOString() }, payUrl: url });
  }
  return json(400, { error: "Unknown action." });
}
