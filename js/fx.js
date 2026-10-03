/* Seawolf Cove effects: custom cursor, tide-fill button entry point,
   "printed by scroll" reveal (the signature), depth gauge, and the nozzle
   trail in the closing act. All page-local; the scrollcraft engine is untouched. */
(function () {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  /* ------------------------------------------------------------ cursor --- */
  function initCursor() {
    if (!fine || reduce) return;
    const el = document.createElement("div");
    el.className = "cursor"; el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<div class="cursor__ring"><span class="cursor__label"></span></div><div class="cursor__dot"></div>';
    document.body.appendChild(el);
    document.documentElement.classList.add("has-cursor");
    const ring = el.querySelector(".cursor__ring"), dot = el.querySelector(".cursor__dot"), label = el.querySelector(".cursor__label");
    let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, vx = 0, vy = 0, shown = false;

    addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY;
      if (!shown) { rx = x; ry = y; shown = true; el.classList.add("is-live"); }
      const t = e.target.closest("[data-cursor], a, button, summary, label, select");
      let state = "", text = "";
      if (t) {
        state = t.dataset.cursor || "link";
        text = t.dataset.cursorLabel || (state === "view" ? "View" : state === "drag" ? "Drag" : "");
      }
      if (e.target.closest("input, textarea, select")) state = "hidden";
      if (el.dataset.state !== state) el.dataset.state = state;
      if (label.textContent !== text) label.textContent = text;
    }, { passive: true });
    document.addEventListener("mouseleave", () => { el.classList.remove("is-live"); shown = false; });
    addEventListener("pointerdown", () => el.classList.add("is-down"));
    addEventListener("pointerup", () => el.classList.remove("is-down"));

    /* spring, not 1:1: the ring has mass and lags, the dot is the true point */
    const loop = () => {
      const k = 0.16, d = 0.72;
      vx = (vx + (x - rx) * k) * d; vy = (vy + (y - ry) * k) * d;
      rx += vx; ry += vy;
      dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      const stretch = Math.min(0.35, Math.hypot(vx, vy) / 60);
      const ang = Math.atan2(vy, vx);
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0) rotate(${ang}rad) scale(${1 + stretch}, ${1 - stretch * 0.6}) rotate(${-ang}rad)`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ------------------------------------- tide fill: rise from entry point */
  function initButtons() {
    const set = (b, e) => {
      const r = b.getBoundingClientRect();
      b.style.setProperty("--tx", ((e.clientX - r.left) / r.width) * 100 + "%");
      b.style.setProperty("--ty", ((e.clientY - r.top) / r.height) * 100 + "%");
    };
    document.addEventListener("pointerover", (e) => { const b = e.target.closest(".btn"); if (b && !b.contains(e.relatedTarget)) set(b, e); });
    document.addEventListener("pointerout", (e) => { const b = e.target.closest(".btn"); if (b && !b.contains(e.relatedTarget)) set(b, e); });
  }

  /* --------------------------------------------------- printed by scroll --
     Each .print element is printed bottom-up in stepped layers as it enters.
     Progress quantises to BANDS so it reads as layers, not a wipe. Once fully
     printed it stays printed (content that re-hides on scroll-up is a defect). */
  const BANDS = 36;
  function initPrint() {
    const items = [...document.querySelectorAll(".print")];
    if (!items.length) return;
    if (reduce) { items.forEach((el) => { el.style.setProperty("--print", 1); el.dataset.done = ""; }); return; }
    for (const el of items) {
      el.style.setProperty("--print", 0);
      if (!el.querySelector(".print__nozzle")) {
        const n = document.createElement("span"); n.className = "print__nozzle"; n.setAttribute("aria-hidden", "true"); el.appendChild(n);
      }
    }
    const live = new Set();
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) live.add(e.target); else live.delete(e.target); }), { rootMargin: "10% 10% 10% 10%" });
    items.forEach((el) => io.observe(el));
    const state = new WeakMap();
    let t0 = performance.now();
    const loop = (t) => {
      for (const el of live) {
        if (el.hasAttribute("data-done")) continue;
        const r = el.getBoundingClientRect();
        let p;
        if (el.dataset.axis === "x") p = clamp((innerWidth * 1.02 - r.left) / (r.width * 0.9 + innerWidth * 0.18));
        else p = clamp((innerHeight * 1.0 - r.top) / (r.height * 0.85 + innerHeight * 0.2));
        /* scroll drives the print, and once a piece is clearly in view the
           printer also keeps going on its own, so nothing is left half-made */
        const s = state.get(el) || { p: 0, seen: 0 };
        const inView = el.dataset.axis === "x" ? r.left < innerWidth * 0.85 : r.top < innerHeight * 0.8;
        if (inView && !s.seen) s.seen = t;
        const timeP = s.seen ? (t - s.seen) / 1300 : 0;
        p = Math.max(s.p, p, timeP);
        s.p = p; state.set(el, s);
        const q = Math.floor(p * BANDS) / BANDS;
        el.style.setProperty("--print", q.toFixed(4));
        el.style.setProperty("--head", (0.5 + 0.45 * Math.sin((t - t0) / 140 + q * 9)).toFixed(3));
        if (q >= 1) el.setAttribute("data-done", "");
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* --------------------------------------------------------- depth gauge -- */
  function initGauge() {
    const g = document.querySelector(".gauge");
    if (!g) return;
    const fill = g.querySelector(".gauge__layers");
    const N = 48;
    for (let i = 0; i < N; i++) fill.appendChild(document.createElement("i"));
    const bars = [...fill.children].reverse();
    const marks = [...g.querySelectorAll("a")];
    const targets = marks.map((a) => document.querySelector(a.getAttribute("href")));
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      const p = scrollY / max, on = Math.round(p * N);
      bars.forEach((b, i) => b.classList.toggle("on", i < on));
      let cur = -1;
      targets.forEach((t, i) => { if (t && t.getBoundingClientRect().top < innerHeight * 0.5) cur = i; });
      marks.forEach((m, i) => m.toggleAttribute("aria-current", i === cur));
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ---------------------------------------------- nozzle trail (the close) */
  function initNozzle() {
    const zone = document.querySelector("[data-nozzle]");
    if (!zone || !fine || reduce) return;
    const c = document.createElement("canvas");
    c.className = "nozzle-canvas"; c.setAttribute("aria-hidden", "true");
    zone.prepend(c);
    const ctx = c.getContext("2d");
    let pts = [], running = false;
    const size = () => { const r = zone.getBoundingClientRect(); const d = Math.min(devicePixelRatio || 1, 2); c.width = r.width * d; c.height = r.height * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    size(); new ResizeObserver(size).observe(zone);
    zone.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const r = zone.getBoundingClientRect();
      pts.push({ x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() });
      if (!running) { running = true; requestAnimationFrame(draw); }
    });
    function draw(now) {
      const r = zone.getBoundingClientRect();
      ctx.clearRect(0, 0, r.width, r.height);
      pts = pts.filter((p) => now - p.t < 1600);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const age = (now - b.t) / 1600;
        /* extruded bead: a stack of thin layers, top one hot coral, cooling to dusk */
        for (let l = 0; l < 3; l++) {
          ctx.strokeStyle = l === 0 ? `rgba(232,130,111,${0.9 * (1 - age)})` : `rgba(110,90,126,${0.55 * (1 - age)})`;
          ctx.lineWidth = 3;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(a.x, a.y + l * 4);
          ctx.lineTo(b.x, b.y + l * 4);
          ctx.stroke();
        }
      }
      if (pts.length) requestAnimationFrame(draw); else running = false;
    }
  }

  const go = () => { initCursor(); initButtons(); initPrint(); initGauge(); initNozzle(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
