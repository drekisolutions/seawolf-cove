/* Home only: pointer depth on the hero planes, and rail item indices for the
   staggered settle. Pointer depth is additive; touch and reduced-motion
   visitors get the full composition without it. */
(function () {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

  document.querySelectorAll(".rail .card").forEach((c, i) => c.style.setProperty("--i", i));
  document.querySelectorAll(".rail .card .card__frame").forEach((f) => f.dataset.axis = "x");

  initLayers();

  const hero = document.querySelector(".hero");
  if (!hero || reduce || !fine) return;
  let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
  hero.addEventListener("pointermove", (e) => {
    tx = (e.clientX / innerWidth) * 2 - 1;
    ty = (e.clientY / innerHeight) * 2 - 1;
    if (!raf) raf = requestAnimationFrame(tick);
  });
  hero.addEventListener("pointerleave", () => { tx = 0; ty = 0; if (!raf) raf = requestAnimationFrame(tick); });
  /* "Get close": a print head re-traces the layer lines as you scroll (every
     visitor), and a loupe magnifies the live frame under the cursor (desktop). */
  function initLayers() {
    const act = document.querySelector("#layers");
    if (!act || reduce) return;
    const stage = act.querySelector(".layers__stage");
    const trace = act.querySelector(".layers__trace");
    const ctx = trace.getContext("2d");
    const video = act.querySelector("video");
    const poster = act.querySelector(".sc-stage__poster");
    let W = 0, H = 0, dpr = 1, visible = false, t0 = performance.now();

    const size = () => {
      const r = stage.getBoundingClientRect();
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height;
      trace.width = W * dpr; trace.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size(); new ResizeObserver(size).observe(stage);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) requestAnimationFrame(draw); }).observe(act);

    /* progress across the act's whole on-screen life, like the clip */
    const progress = () => {
      const r = act.getBoundingClientRect();
      return Math.min(1, Math.max(0, (innerHeight - r.top) / (r.height + innerHeight)));
    };

    function draw(now) {
      if (!visible) return;
      const p = progress();
      const gap = W < 700 ? 13 : 17;
      const x0 = W * 0.38, x1 = W * 0.96, y0 = H * 0.14, y1 = H * 0.86;
      const lines = Math.floor((y1 - y0) / gap);
      const done = Math.min(lines - 1, Math.floor(p * 1.25 * lines));
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round";
      /* the layers bow with the curved wall of the print, so the bead does too */
      const arc = (x) => { const u = (x - x0) / (x1 - x0); return -Math.sin(u * Math.PI) * gap * 1.6 + u * gap * 1.2; };
      const TRAIL = 9;
      /* the last few finished layers: warm beads that cool and fade behind the head */
      for (let i = Math.max(0, done - TRAIL); i < done; i++) {
        const y = y0 + i * gap;
        const age = (done - i) / TRAIL;
        ctx.strokeStyle = `rgba(${Math.round(240 - age * 110)},${Math.round(150 - age * 60)},${Math.round(120 + age * 10)},${0.55 * (1 - age)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let x = x0; x <= x1; x += 16) x === x0 ? ctx.moveTo(x, y + arc(x)) : ctx.lineTo(x, y + arc(x));
        ctx.stroke();
      }
      /* the current layer: the head sweeps back and forth along it, laying the bead */
      const y = y0 + done * gap;
      const sweep = ((now - t0) / 1400) % 2;
      const k = sweep < 1 ? sweep : 2 - sweep;
      const ease = k * k * (3 - 2 * k);
      const dir = done % 2 === 0;
      const hx = dir ? x0 + (x1 - x0) * ease : x1 - (x1 - x0) * ease;
      const g = ctx.createLinearGradient(dir ? x0 : x1, y, hx, y);
      g.addColorStop(0, "rgba(232,130,111,0.1)"); g.addColorStop(1, "rgba(244,195,168,0.95)");
      ctx.strokeStyle = g; ctx.lineWidth = 2.4;
      ctx.beginPath();
      const from = dir ? x0 : x1, step = dir ? 12 : -12;
      ctx.moveTo(from, y + arc(from));
      for (let x = from; dir ? x < hx : x > hx; x += step) ctx.lineTo(x, y + arc(x));
      ctx.lineTo(hx, y + arc(hx));
      ctx.stroke();
      const hy = y + arc(hx);
      /* nozzle: a hot point with a soft bloom, and the head above it */
      const bloom = ctx.createRadialGradient(hx, hy, 0, hx, hy, 26);
      bloom.addColorStop(0, "rgba(244,195,168,0.9)"); bloom.addColorStop(0.3, "rgba(232,130,111,0.35)"); bloom.addColorStop(1, "rgba(232,130,111,0)");
      ctx.fillStyle = bloom; ctx.beginPath(); ctx.arc(hx, hy, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#F6F2EE"; ctx.beginPath(); ctx.arc(hx, hy, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(246,242,238,0.85)";
      ctx.fillRect(hx - 9, hy - 16, 18, 8);
      ctx.fillRect(hx - 2, hy - 9, 4, 5);
      requestAnimationFrame(draw);
    }

    if (!fine) return;
    const loupe = act.querySelector(".layers__loupe");
    const lc = loupe.querySelector("canvas");
    const lctx = lc.getContext("2d");
    const L = 220, ZOOM = 1.8;
    lc.width = L * dpr; lc.height = L * dpr;
    let mx = 0, my = 0, lx = 0, ly = 0, on = false, raf = 0;
    stage.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse") return; on = true; lx = mx = e.clientX; ly = my = e.clientY; loupe.classList.add("is-on"); if (!raf) raf = requestAnimationFrame(lens); });
    stage.addEventListener("pointermove", (e) => { mx = e.clientX; my = e.clientY; });
    stage.addEventListener("pointerleave", () => { on = false; loupe.classList.remove("is-on"); });
    function lens() {
      lx += (mx - lx) * 0.22; ly += (my - ly) * 0.22;
      const r = stage.getBoundingClientRect();
      const x = lx - r.left, y = ly - r.top;
      loupe.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      /* sample whatever is on screen: the decoded frame once painted, else the poster */
      const src = video && video.readyState >= 2 && video.closest(".sc-has-clip") ? video : poster;
      const sw = src.videoWidth || src.naturalWidth, sh = src.videoHeight || src.naturalHeight;
      if (sw && sh) {
        const cover = Math.max(r.width / sw, r.height / sh);
        const ox = (r.width - sw * cover) / 2, oy = (r.height - sh * cover) / 2;
        const size = L / ZOOM / cover;
        const sx = (x - ox) / cover - size / 2, sy = (y - oy) / cover - size / 2;
        lctx.drawImage(src, sx, sy, size, size, 0, 0, lc.width, lc.height);
      }
      raf = on || Math.abs(mx - lx) > 0.5 ? requestAnimationFrame(lens) : 0;
    }
  }

  function tick() {
    x += (tx - x) * 0.08; y += (ty - y) * 0.08;
    hero.style.setProperty("--hx", x.toFixed(4));
    hero.style.setProperty("--hy", y.toFixed(4));
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(tick) : 0;
  }
})();
