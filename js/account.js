/* Customer account: sign in with an emailed link (Supabase Auth), then see your own orders and
   quotes. Row level security in the database means a customer can only ever read their own rows. */
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/+esm";

const cfg = window.SWC_SUPABASE;
const root = document.querySelector("[data-account]");
const signin = root.querySelector("[data-signin]");
const dash = root.querySelector("[data-dash]");
const loading = root.querySelector("[data-loading]");
const sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, detectSessionInUrl: true } });

const money = (c) => "$" + ((c || 0) / 100).toFixed(2);
const date = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const ORDER_STEPS = ["paid", "in_production", "printed", "packed", "shipped", "delivered"];
const ORDER_LABEL = { pending: "Waiting for payment", paid: "Order received", in_production: "Being made", printed: "Printed and checked", packed: "Packed", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", refunded: "Refunded" };
const QUOTE_LABEL = { new: "Received", reviewing: "We're reviewing it", needs_info: "We have a question", quoted: "Quote ready for you", approved: "Approved", declined: "Declined", expired: "Expired", converted: "Became an order", cancelled: "Cancelled" };
const TRACK = { usps: "https://tools.usps.com/go/TrackConfirmAction?tLabels=", ups: "https://www.ups.com/track?tracknum=", fedex: "https://www.fedex.com/fedextrack/?trknbr=" };

function showSignin() {
  loading.hidden = true; dash.hidden = true; signin.hidden = false;
  const status = signin.querySelector(".form__status");
  signin.onsubmit = async (e) => {
    e.preventDefault();
    const btn = signin.querySelector("button");
    const email = signin.email.value.trim();
    btn.disabled = true; status.style.color = ""; status.textContent = "Sending…";
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + "/account", shouldCreateUser: true } });
    btn.disabled = false;
    if (error) { status.style.color = "var(--sc-bad)"; status.textContent = /rate|seconds/i.test(error.message) ? "Please wait a minute before asking for another link." : "We couldn't send the link. Please check the address and try again."; return; }
    status.textContent = "Check your inbox. We sent a sign-in link to " + email + ". It works once and expires in an hour.";
  };
}

function orderCard(o) {
  const card = el("article", "acct-card");
  const head = el("div", "acct-card__head");
  head.append(el("h3", null, "Order " + o.number), el("span", "pill pill--" + o.status, ORDER_LABEL[o.status] || o.status));
  card.append(head, el("p", "muted", date(o.created_at) + " · " + money(o.total_cents)));
  if (ORDER_STEPS.includes(o.status)) {
    const bar = el("ol", "track");
    const at = ORDER_STEPS.indexOf(o.status);
    ORDER_STEPS.forEach((s, i) => { const li = el("li", i <= at ? "is-done" : "", ORDER_LABEL[s]); if (i === at) li.setAttribute("aria-current", "step"); bar.append(li); });
    card.append(bar);
  }
  const items = el("ul", "acct-items");
  for (const it of o.order_items || []) {
    const opts = Object.values(it.options || {}).filter(Boolean).join(" · ");
    items.append(el("li", null, `${it.qty} × ${it.name}${opts ? " (" + opts + ")" : ""}`));
  }
  card.append(items);
  if (o.tracking_number) {
    const p = el("p", null, "Tracking: ");
    const base = TRACK[(o.carrier || "").toLowerCase()];
    if (base) { const a = el("a", null, o.tracking_number); a.href = base + encodeURIComponent(o.tracking_number); a.rel = "noopener"; a.target = "_blank"; p.append(a); } else p.append(o.tracking_number);
    card.append(p);
  }
  const events = (o.order_events || []).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  if (events.length) {
    const ul = el("ul", "acct-events");
    for (const ev of events) ul.append(el("li", null, `${date(ev.created_at)}: ${ev.message || ORDER_LABEL[ev.status] || ev.status}`));
    card.append(ul);
  }
  return card;
}

function quoteCard(q) {
  const card = el("article", "acct-card");
  const head = el("div", "acct-card__head");
  head.append(el("h3", null, "Quote " + q.number), el("span", "pill pill--" + q.status, QUOTE_LABEL[q.status] || q.status));
  card.append(head, el("p", "muted", q.project_type + " · requested " + date(q.created_at)));
  card.append(el("p", "acct-idea", q.idea.length > 180 ? q.idea.slice(0, 180) + "…" : q.idea));
  if (["quoted", "approved"].includes(q.status) && q.approval_token) {
    const a = el("a", "btn btn--sm", q.status === "quoted" ? `View quote: ${money((q.quoted_cents || 0) + (q.shipping_cents || 0))}` : "View and pay");
    a.href = "/approve?t=" + q.approval_token;
    card.append(a);
  }
  return card;
}

async function showDash(session) {
  signin.hidden = true;
  const [orders, quotes] = await Promise.all([
    sb.from("orders").select("number,status,total_cents,created_at,carrier,tracking_number,order_items(name,options,qty),order_events(status,message,created_at)").order("created_at", { ascending: false }),
    sb.from("quotes").select("number,status,project_type,idea,quoted_cents,shipping_cents,approval_token,created_at").order("created_at", { ascending: false }),
  ]);
  dash.innerHTML = "";
  const top = el("div", "acct-top");
  top.append(el("p", null, "Signed in as " + session.user.email));
  const out = el("button", "btn btn--ghost btn--sm", "Sign out"); out.type = "button";
  out.addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });
  top.append(out);
  dash.append(top);
  if (orders.error || quotes.error) { dash.append(el("p", "note", "We couldn't load your history just now. Please refresh in a moment.")); }
  const sec = (title, rows, make, empty) => {
    const s = el("section", "acct-sec");
    s.append(el("h2", null, title));
    if (!rows || !rows.length) s.append(el("p", "muted", empty));
    else rows.forEach((r) => s.append(make(r)));
    dash.append(s);
  };
  sec("Orders", orders.data, orderCard, "No orders yet. Orders placed with this email address will show up here.");
  sec("Custom quotes", quotes.data, quoteCard, "No quote requests yet.");
  const cta = el("p", "btn-row");
  const a1 = el("a", "btn", "Shop our creations"); a1.href = "/shop";
  const a2 = el("a", "btn btn--ghost", "Request a custom quote"); a2.href = "/quote";
  cta.append(a1, a2);
  dash.append(cta);
  loading.hidden = true; dash.hidden = false;
}

// ---- shop owner: hand the sign-in to the dashboard on Brea's computer ------------------------------
// The dashboard opens /account?desk=<port>. After the emailed link brings her back here, the session
// moves to the dashboard (http://localhost:<port>/connect) and this browser signs itself out, so only
// the dashboard keeps it (two copies refreshing the same session would cancel each other).
const deskParam = new URLSearchParams(location.search).get("desk");
const store = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
if (deskParam && /^\d{2,5}$/.test(deskParam)) store("swc-desk", deskParam);

async function isOwner() {
  const { data, error } = await sb.rpc("is_shop_owner");
  return !error && data === true;
}

async function handOff(session) {
  const port = read("swc-desk") || "4700";
  const p = new URLSearchParams({ access_token: session.access_token, refresh_token: session.refresh_token, expires_at: String(session.expires_at || ""), email: session.user.email || "" });
  store("swc-desk", null);
  await sb.auth.signOut({ scope: "local" });
  location.href = `http://localhost:${port}/connect#${p}`;
}

function showOwner(session) {
  signin.hidden = true; loading.hidden = true;
  dash.innerHTML = "";
  const box = el("section", "acct-sec");
  box.append(el("h2", null, "Hi Brea, you're signed in as the shop owner"));
  box.append(el("p", null, "Signed in as " + session.user.email + ". Open your shop desk on the computer where the dashboard is installed and running."));
  const row = el("p", "btn-row");
  const go = el("button", "btn", "Open my shop desk"); go.type = "button";
  go.addEventListener("click", () => { go.disabled = true; go.textContent = "Opening…"; handOff(session); });
  const out = el("button", "btn btn--ghost", "Sign out"); out.type = "button";
  out.addEventListener("click", async () => { await sb.auth.signOut({ scope: "local" }); location.reload(); });
  row.append(go, out);
  box.append(row);
  dash.append(box);
  dash.hidden = false;
  if (read("swc-desk")) { go.disabled = true; go.textContent = "Opening your shop desk…"; handOff(session); }
}

async function route(session) {
  if (await isOwner()) showOwner(session);
  else showDash(session);
}

if (deskParam) {
  const t = signin.querySelector("h2, h1, legend");
  if (t) t.textContent = "Sign in to your shop desk";
}

const err = new URLSearchParams(location.hash.slice(1)).get("error_description");
const { data: { session } } = await sb.auth.getSession();
let routed = false;
if (session) { routed = true; route(session); }
else {
  showSignin();
  if (err) { const s = signin.querySelector(".form__status"); s.style.color = "var(--sc-bad)"; s.textContent = "That sign-in link has expired or was already used. Send yourself a new one below."; }
}
sb.auth.onAuthStateChange((event, s) => { if (event === "SIGNED_IN" && s && !routed) { routed = true; route(s); } });
