/* Quote approval page: /approve?t=TOKEN. Shows the quote, lets the customer approve or decline,
   and sends them to secure payment once approved. Nothing is charged before they choose to pay. */
(function () {
  "use strict";
  const box = document.querySelector("[data-approve]");
  if (!box) return;
  const t = new URLSearchParams(location.search).get("t") || "";
  const money = (c) => "$" + ((c || 0) / 100).toFixed(2);
  const date = (d) => (d ? new Date(d.length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "");
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  let canPay = false;

  function row(dl, k, v) { if (!v) return; dl.append(el("dt", null, k), el("dd", null, v)); }

  function render(q, msg) {
    box.innerHTML = "";
    const head = el("div", "quote-card__head");
    head.append(el("p", "eyebrow", "Quote " + q.number), el("h2", null, q.projectType));
    if (q.name) head.append(el("p", "muted", "Prepared for " + q.name));
    box.append(head);

    const dl = el("dl", "quote-card__facts");
    row(dl, "Your idea", q.idea);
    row(dl, "Quantity", q.quantity > 1 ? String(q.quantity) : "");
    row(dl, "Material", q.material);
    row(dl, "Color", q.color);
    row(dl, "Needed by", date(q.neededBy));
    box.append(dl);

    if (["new", "reviewing", "needs_info"].includes(q.status)) {
      box.append(el("p", "note", "We're still working on this quote. You'll get an email with the price as soon as it's ready."));
      return;
    }
    if (q.message) { const m = el("div", "quote-card__msg"); m.append(el("h3", null, "A note from Seawolf Cove"), el("p", null, q.message)); box.append(m); }

    const price = el("div", "quote-card__price");
    const total = (q.priceCents || 0) + (q.shippingCents || 0);
    price.append(el("span", null, "Project"), el("strong", null, money(q.priceCents)));
    if (q.shippingCents) price.append(el("span", null, "Shipping"), el("strong", null, money(q.shippingCents)));
    price.append(el("span", "total", "Total"), el("strong", "total", money(total)));
    box.append(price);
    if (q.leadTime) box.append(el("p", "muted", "Estimated time: " + q.leadTime));
    if (q.expiresAt && q.status === "quoted") box.append(el("p", "muted", "This price is good until " + date(q.expiresAt) + "."));
    if (msg) box.append(el("p", "form__status", msg));

    const actions = el("div", "quote-card__actions");
    if (q.status === "quoted") {
      const note = el("textarea"); note.placeholder = "Anything to add? (optional)"; note.setAttribute("aria-label", "Note to Seawolf Cove"); note.maxLength = 2000;
      const yes = el("button", "btn", canPay ? "Approve and pay" : "Approve this quote"); yes.type = "button";
      const no = el("button", "btn btn--ghost", "No thanks"); no.type = "button";
      yes.addEventListener("click", () => act("approve", note.value, yes));
      no.addEventListener("click", () => { if (confirm("Decline this quote? You can always ask us for a new one.")) act("decline", note.value, no); });
      actions.append(note, el("div", "btn-row"));
      actions.lastChild.append(yes, no);
      actions.append(el("p", "muted small", "Approving tells us to go ahead. " + (canPay ? "You'll pay securely through Stripe on the next page." : "We'll be in touch about payment.")));
    } else if (q.status === "approved" && !q.paid) {
      actions.append(el("p", "note", "You approved this quote on " + date(q.approvedAt) + ". Thank you!"));
      if (canPay) { const pay = el("button", "btn", "Pay now"); pay.type = "button"; pay.addEventListener("click", () => act("pay", "", pay)); actions.append(pay); }
    } else if (q.status === "converted" || q.paid) {
      actions.append(el("p", "note", "Approved and paid. Your project is in our queue, and you can follow it from your account."));
      const a = el("a", "btn btn--ghost", "Go to your account"); a.href = "/account"; actions.append(a);
    } else if (q.status === "declined") {
      actions.append(el("p", "note", "You declined this quote. If you change your mind or want a different option, just reply to our email."));
    } else if (q.status === "expired") {
      actions.append(el("p", "note", "This quote has expired. Reply to our email and we'll send you an updated one."));
    } else {
      actions.append(el("p", "note", "This quote is closed. Questions? Contact us anytime."));
    }
    box.append(actions);
  }

  async function act(action, note, btn) {
    btn.disabled = true;
    try {
      const res = await fetch("/api/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t, action, note }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Something went wrong. Please try again.");
      if (out.payUrl) { location.href = out.payUrl; return; }
      render(out.quote, action === "decline" ? "Thanks for letting us know." : "Thank you! We've got your approval.");
    } catch (err) {
      btn.disabled = false;
      alert(err.message);
    }
  }

  if (!t) { box.innerHTML = '<p class="note">This page needs the link from your quote email. Can\'t find it? <a href="/contact">Contact us</a>.</p>'; return; }
  fetch("/api/approve?t=" + encodeURIComponent(t))
    .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
    .then(({ ok, j }) => {
      if (!ok) { box.innerHTML = ""; box.append(el("p", "note", j.error || "We couldn't load this quote.")); return; }
      canPay = j.canPay;
      render(j.quote);
    })
    .catch(() => { box.innerHTML = '<p class="note">We couldn\'t load this quote. Please try again in a moment.</p>'; });
})();
