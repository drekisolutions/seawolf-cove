/* Shop grid filters/sort and the product page (gallery, options, add to bag). */
(function () {
  "use strict";
  const Bag = window.SeawolfBag;

  /* ---------------------------------------------------------- shop grid -- */
  const grid = document.querySelector("[data-grid]");
  if (grid) {
    const cards = [...grid.querySelectorAll(".card")];
    const chips = [...document.querySelectorAll("[data-filter]")];
    const sort = document.querySelector("[data-sort]");
    const status = document.querySelector("[data-grid-status]");
    const apply = (f) => {
      chips.forEach((c) => c.setAttribute("aria-pressed", String(c.dataset.filter === f)));
      const [kind, val] = f.split(":");
      let n = 0;
      cards.forEach((c) => { const on = f === "all" || (kind === "c" ? c.dataset.cat === val : c.dataset.dept === val); c.hidden = !on; if (on) n++; });
      if (status) status.textContent = `${n} ${n === 1 ? "item" : "items"}`;
      const url = new URL(location.href);
      if (f === "all") url.searchParams.delete("f"); else url.searchParams.set("f", f);
      history.replaceState(null, "", url);
    };
    chips.forEach((c) => c.addEventListener("click", () => apply(c.dataset.filter)));
    const start = new URLSearchParams(location.search).get("f");
    apply(chips.some((c) => c.dataset.filter === start) ? start : "all");
    if (sort) sort.addEventListener("change", () => {
      const v = sort.value;
      const sorted = cards.slice().sort((a, b) => {
        if (v === "low") return a.dataset.price - b.dataset.price;
        if (v === "high") return b.dataset.price - a.dataset.price;
        return a.dataset.order - b.dataset.order;
      });
      sorted.forEach((c) => grid.appendChild(c));
    });
    if (new URLSearchParams(location.search).get("checkout") === "cancelled") {
      const note = document.querySelector("[data-cancel-note]");
      if (note) note.hidden = false;
    }
  }

  /* ---------------------------------------- featured cards: quick add -- */
  if (Bag) document.querySelectorAll("[data-quick]").forEach((card) => {
    const slug = card.dataset.quick;
    const priceEl = card.querySelector("[data-price]");
    const msg = card.querySelector(".feat__msg");
    const chosen = () => Object.fromEntries([...card.querySelectorAll("select")].map((s) => [s.name, s.value]));
    const update = () => { const p = Bag.product(slug); if (!p) return; const a = Bag.price(p, chosen()); priceEl.textContent = a ? Bag.money(a) : priceEl.dataset.from; };
    card.addEventListener("change", update);
    Bag.ready.then(update);
    card.querySelector("[data-quick-add]").addEventListener("click", () => {
      if (!Bag.product(slug)) return;
      Bag.add(slug, chosen(), 1);
      msg.textContent = "Added to your cart.";
      Bag.open();
    });
  });

  /* ------------------------------------------------------- product page -- */
  const pdp = document.querySelector("[data-pdp]");
  if (pdp && Bag) {
    const slug = pdp.dataset.pdp;
    const main = pdp.querySelector(".pdp__main img");
    pdp.querySelectorAll(".pdp__thumbs button").forEach((b) => b.addEventListener("click", () => {
      pdp.querySelectorAll(".pdp__thumbs button").forEach((x) => x.setAttribute("aria-current", "false"));
      b.setAttribute("aria-current", "true");
      main.src = b.dataset.full; main.alt = b.dataset.alt;
    }));

    const priceEl = pdp.querySelector("[data-price]");
    const qtyOut = pdp.querySelector(".qty output");
    const msg = pdp.querySelector(".buy__msg");
    let qty = 1;
    const chosen = () => Object.fromEntries([...pdp.querySelectorAll(".opt input:checked")].map((i) => [i.name, i.value]));
    const update = () => {
      const p = Bag.product(slug); if (!p) return;
      const amt = Bag.price(p, chosen());
      priceEl.textContent = amt ? Bag.money(amt * qty) + (qty > 1 ? ` (${Bag.money(amt)} each)` : "") : priceEl.dataset.from;
    };
    pdp.addEventListener("change", update);
    pdp.querySelector("[data-qty-dec]").addEventListener("click", () => { qty = Math.max(1, qty - 1); qtyOut.textContent = qty; update(); });
    pdp.querySelector("[data-qty-inc]").addEventListener("click", () => { qty = Math.min(25, qty + 1); qtyOut.textContent = qty; update(); });
    Bag.ready.then(update);

    const add = (thenOpen) => {
      const p = Bag.product(slug);
      const opts = chosen();
      const missing = p.options.find((o) => !opts[o.key]);
      if (missing) {
        msg.textContent = `Choose a ${missing.label.toLowerCase()} first.`;
        pdp.querySelector(`.opt[data-key="${missing.key}"] input`).focus();
        return;
      }
      Bag.add(slug, opts, qty);
      msg.textContent = `Added to your cart.`;
      if (thenOpen) Bag.open();
    };
    pdp.querySelector("[data-add]").addEventListener("click", () => add(true));
  }
})();
