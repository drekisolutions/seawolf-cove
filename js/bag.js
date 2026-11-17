/* Seawolf Cove bag. Lines live in localStorage (a per-visitor convenience);
   prices shown here are previews. The server re-prices every line from
   products.json before Stripe sees it, so nothing here is trusted. */
(function () {
  "use strict";
  const KEY = "swc-bag-v1";
  const money = (c) => "$" + (c / 100).toFixed(2);
  let catalog = null;
  const ready = fetch(document.documentElement.dataset.root + "data/products.json").then((r) => r.json()).then((d) => { catalog = d; return d; });

  const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const write = (lines) => { try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch { /* private mode: bag lives for this page only */ } memory = lines; render(); };
  let memory = read();
  const lines = () => memory;

  function product(slug) { return catalog && catalog.products.find((p) => p.slug === slug); }
  function price(p, options) {
    if (!p) return null;
    let amt = p.basePrice ?? null;
    for (const o of p.options) {
      const v = o.values.find((x) => x.value === options[o.key]);
      if (!v) return null;
      if (typeof v.price === "number") amt = v.price;
    }
    if (p.priceMatrix) amt = p.priceMatrix[p.options.map((o) => options[o.key]).join("|")] ?? null;
    return amt;
  }
  // GA4 ecommerce events. gtag only exists when the build has a GA4 ID.
  function track(name, items) {
    if (typeof window.gtag !== "function") return;
    ready.then(() => {
      const rows = items.map((l) => {
        const p = product(l.slug);
        const amt = price(p, l.options);
        return { item_id: l.slug, item_name: p ? p.name : l.slug, item_variant: Object.values(l.options).join(" / ") || undefined, price: amt == null ? undefined : amt / 100, quantity: l.qty };
      });
      const value = rows.reduce((a, r) => a + (r.price || 0) * r.quantity, 0);
      window.gtag("event", name, { currency: "USD", value: Math.round(value * 100) / 100, items: rows });
    }).catch(() => {});
  }
  const lineKey = (slug, options) => slug + "::" + JSON.stringify(Object.entries(options).sort());

  function add(slug, options, qty = 1) {
    const all = lines().slice();
    const k = lineKey(slug, options);
    const hit = all.find((l) => lineKey(l.slug, l.options) === k);
    if (hit) hit.qty = Math.min(25, hit.qty + qty); else all.push({ slug, options, qty });
    write(all);
    track("add_to_cart", [{ slug, options, qty }]);
  }

  /* ------------------------------------------------------------ drawer -- */
  const root = document.documentElement.dataset.root || "";
  let drawer, list, totalEl, errEl, checkoutBtn, lastFocus;
  function build() {
    drawer = document.querySelector(".bag");
    if (!drawer) return;
    list = drawer.querySelector(".bag__list");
    totalEl = drawer.querySelector("[data-bag-total]");
    errEl = drawer.querySelector(".bag__error");
    checkoutBtn = drawer.querySelector("[data-checkout]");
    drawer.querySelector(".bag__scrim").addEventListener("click", close);
    drawer.querySelector("[data-bag-close]").addEventListener("click", close);
    document.addEventListener("keydown", (e) => {
      if (!drawer.classList.contains("is-open")) return;
      if (e.key === "Escape") close();
      if (e.key === "Tab") { /* keep focus inside the open drawer */
        const f = [...drawer.querySelectorAll("button, a[href], select, input")].filter((n) => !n.disabled && n.offsetParent);
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    checkoutBtn.addEventListener("click", checkout);
    document.querySelectorAll("[data-bag-open]").forEach((b) => b.addEventListener("click", open));
    list.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-act]"); if (!b) return;
      const i = Number(b.closest("li").dataset.i), all = lines().slice();
      if (b.dataset.act === "inc") all[i].qty = Math.min(25, all[i].qty + 1);
      if (b.dataset.act === "dec") all[i].qty = Math.max(1, all[i].qty - 1);
      if (b.dataset.act === "rm") all.splice(i, 1);
      write(all);
    });
  }
  function open() {
    lastFocus = document.activeElement;
    drawer.classList.add("is-open"); drawer.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    setTimeout(() => drawer.querySelector("[data-bag-close]").focus(), 60);
  }
  function close() {
    drawer.classList.remove("is-open"); drawer.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    lastFocus && lastFocus.focus && lastFocus.focus();
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function render() {
    const n = lines().reduce((s, l) => s + l.qty, 0);
    document.querySelectorAll(".bag-count").forEach((c) => { c.textContent = n; c.dataset.n = n; });
    if (!list || !catalog) return;
    let total = 0;
    list.innerHTML = lines().map((l, i) => {
      const p = product(l.slug); if (!p) return "";
      const each = price(p, l.options) || 0; total += each * l.qty;
      const opts = p.options.map((o) => l.options[o.key]).filter(Boolean).join(" · ");
      return `<li class="bag__item" data-i="${i}">
        <img src="${root}assets/products/${p.slug}/1-s.webp" alt="" width="76" height="76">
        <div><h3>${esc(p.name)}</h3><p>${esc(opts || p.material)}</p>
          <div class="bag__qty"><button type="button" data-act="dec" aria-label="One fewer ${esc(p.name)}">&minus;</button><span>${l.qty}</span><button type="button" data-act="inc" aria-label="One more ${esc(p.name)}">+</button></div>
          <button type="button" class="bag__remove" data-act="rm">Remove</button></div>
        <div class="bag__price">${money(each * l.qty)}</div></li>`;
    }).join("") || `<li class="bag__empty">Your cart is empty. The cove is full of useful things.</li>`;
    totalEl.textContent = money(total);
    checkoutBtn.disabled = lines().length === 0;
  }
  async function checkout() {
    errEl.textContent = "";
    checkoutBtn.disabled = true;
    const label = checkoutBtn.querySelector(".btn__roll span");
    const was = label ? label.textContent : "";
    if (label) label.textContent = "Opening secure checkout";
    track("begin_checkout", lines());
    try {
      const res = await fetch(root + "api/checkout", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: lines() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Checkout is unavailable right now.");
      location.href = data.url;
    } catch (err) {
      errEl.textContent = err.message;
      checkoutBtn.disabled = false;
      if (label) label.textContent = was;
    }
  }

  window.SeawolfBag = { add, open, price, product, ready, money, clear: () => write([]) };
  const go = () => { build(); ready.then(render); render(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
  addEventListener("storage", (e) => { if (e.key === KEY) { memory = read(); render(); } });
})();
