/* Seawolf Cove water. The header (calm water background, compress on scroll,
   mobile water menu) and one small height-field ripple simulation for the hero
   lake. Canvas 2D, no dependencies. Sleeps when calm, hidden or offscreen. */
(function () {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;

  class Ripples {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.cols = opts.cols || 220;
      this.rows = opts.rows || 22;
      this.damp = opts.damp || 0.982;
      this.light = opts.light || [244, 195, 168];
      this.dark = opts.dark || [18, 16, 20];
      this.gain = opts.gain || 9;
      this.lightCap = opts.lightCap || 150;
      this.a = new Float32Array(this.cols * this.rows);
      this.b = new Float32Array(this.cols * this.rows);
      this.off = document.createElement("canvas");
      this.off.width = this.cols; this.off.height = this.rows;
      this.octx = this.off.getContext("2d");
      this.img = this.octx.createImageData(this.cols, this.rows);
      this.energy = 0;
      this.visible = true;
      this.listeners = [];
      this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas);
      new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; if (this.visible) this.wake(); }).observe(canvas);
      document.addEventListener("visibilitychange", () => { if (!document.hidden) this.wake(); });
    }
    resize() {
      const r = this.canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 1.5);
      this.w = r.width; this.h = r.height;
      this.canvas.width = Math.max(1, Math.round(r.width * dpr));
      this.canvas.height = Math.max(1, Math.round(r.height * dpr));
      this.draw();
    }
    /* x, y in 0..1 of the canvas box */
    drop(x, y, radius = 2, strength = 1) {
      if (reduce) return;
      const cx = Math.round(x * (this.cols - 1)), cy = Math.round(y * (this.rows - 1));
      const r = Math.max(1, Math.round(radius));
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
        const xx = cx + i, yy = cy + j;
        if (xx < 1 || yy < 1 || xx >= this.cols - 1 || yy >= this.rows - 1) continue;
        const d = Math.hypot(i, j) / r;
        if (d <= 1) this.a[yy * this.cols + xx] += strength * (0.5 + 0.5 * Math.cos(Math.PI * d));
      }
      this.wake();
    }
    /* height at x, y (0..1), smoothed: used to float letters */
    heightAt(x, y = 0.5) {
      const cx = Math.min(this.cols - 2, Math.max(1, Math.round(x * (this.cols - 1))));
      const cy = Math.min(this.rows - 2, Math.max(1, Math.round(y * (this.rows - 1))));
      const i = cy * this.cols + cx, c = this.cols;
      return (this.a[i] * 2 + this.a[i - 1] + this.a[i + 1] + this.a[i - c] + this.a[i + c]) / 6;
    }
    slopeAt(x, y = 0.5) {
      const dx = 1 / this.cols;
      return this.heightAt(Math.min(1, x + dx), y) - this.heightAt(Math.max(0, x - dx), y);
    }
    step() {
      const { cols, rows, damp } = this;
      let a = this.a, b = this.b, e = 0;
      for (let y = 1; y < rows - 1; y++) {
        for (let x = 1; x < cols - 1; x++) {
          const i = y * cols + x;
          const v = ((a[i - 1] + a[i + 1] + a[i - cols] + a[i + cols]) * 0.5 - b[i]) * damp;
          b[i] = v; e += v < 0 ? -v : v;
        }
      }
      this.a = b; this.b = a; this.energy = e / (cols * rows);
    }
    draw() {
      const { cols, rows, a, img, gain } = this;
      const d = img.data, L = this.light, D = this.dark;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const i = y * cols + x, p = i * 4;
          const sx = (a[i + 1] || 0) - (a[i - 1] || 0);
          const sy = (a[i + cols] || 0) - (a[i - cols] || 0);
          const s = (sx * 0.8 - sy * 0.6) * gain;
          if (s > 0) { d[p] = L[0]; d[p + 1] = L[1]; d[p + 2] = L[2]; d[p + 3] = Math.min(this.lightCap, s * 255); }
          else { d[p] = D[0]; d[p + 1] = D[1]; d[p + 2] = D[2]; d[p + 3] = Math.min(200, -s * 255); }
        }
      }
      this.octx.putImageData(img, 0, 0);
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
      ctx.drawImage(this.off, 0, 0, this.canvas.width, this.canvas.height);
    }
    wake() {
      if (this.running || reduce) return;
      this.running = true;
      const tick = () => {
        this.step(); this.step();
        this.draw();
        for (const fn of this.listeners) fn();
        if (this.energy < 0.00012 || !this.visible || document.hidden) {
          this.running = false;
          for (const fn of this.listeners) fn(true);
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    /* pointer moving over `el` stirs the water, scaled by speed */
    bindPointer(el, { radius = 2.4, scale = 0.05, maxStrength = 3, every = 140, travel = 36 } = {}) {
      let last = null, lastDrop = null;
      el.addEventListener("pointermove", (ev) => {
        if (ev.pointerType !== "mouse" && ev.pointerType !== "pen") return;
        const r = this.canvas.getBoundingClientRect();
        const x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height;
        if (x < 0 || x > 1 || y < 0 || y > 1) return;
        const now = performance.now();
        if (last) {
          const dt = Math.max(8, now - last.t);
          const speed = Math.hypot(ev.clientX - last.x, ev.clientY - last.y) / dt;
          const far = !lastDrop || Math.hypot(ev.clientX - lastDrop.x, ev.clientY - lastDrop.y) > travel;
          if (far && (!lastDrop || now - lastDrop.t > every)) {
            this.drop(x, y, radius, Math.min(maxStrength, 0.35 + speed * scale * 20));
            lastDrop = { x: ev.clientX, y: ev.clientY, t: now };
          }
        }
        last = { x: ev.clientX, y: ev.clientY, t: now };
      });
      el.addEventListener("pointerleave", () => { last = null; });
      el.addEventListener("pointerdown", (ev) => {
        const r = this.canvas.getBoundingClientRect();
        this.drop((ev.clientX - r.left) / r.width, (ev.clientY - r.top) / r.height, radius * 2.2, maxStrength * 1.6);
      });
    }
  }
  window.SeawolfRipples = Ripples;

  /* ---------------------------------------------------------- the nav ---- */

  function initNav() {
    const nav = document.querySelector(".wave-nav");
    if (!nav) return;
    /* The header is still water, but calm: no ripple sim, no floating letters. */

    /* compress on scroll down, restore on scroll up; darken with depth */
    let lastY = scrollY;
    const onScroll = () => {
      const y = scrollY, max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
      nav.classList.toggle("is-tight", y > 80 && y > lastY);
      if (y < lastY - 4 || y < 80) nav.classList.remove("is-tight");
      nav.style.setProperty("--depth", (y / max).toFixed(3));
      lastY = y;
    };
    addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    /* mobile sea sheet */
    const sheet = document.querySelector(".sea-sheet");
    const open = nav.querySelector(".wave-nav__menu");
    if (sheet && open) {
      const close = sheet.querySelector(".sea-sheet__close");
      const setOpen = (on, from) => {
        if (from) {
          const r = from.getBoundingClientRect();
          sheet.style.setProperty("--sx", r.left + r.width / 2 + "px");
          sheet.style.setProperty("--sy", r.top + r.height / 2 + "px");
        }
        sheet.classList.toggle("is-open", on);
        open.setAttribute("aria-expanded", String(on));
        document.body.style.overflow = on ? "hidden" : "";
        if (on) sheet.querySelector("a").focus(); else open.focus();
      };
      open.addEventListener("click", () => setOpen(true, open));
      close.addEventListener("click", () => setOpen(false, close));
      sheet.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false, close); });
    }
  }

  /* ------------------------------------------------------ the hero lake -- */
  function initLake() {
    const lake = document.querySelector("[data-lake]");
    if (!lake) return;
    const canvas = lake.querySelector("canvas");
    const water = new Ripples(canvas, { cols: 200, rows: 56, damp: 0.986, gain: 5, lightCap: 110, light: [244, 195, 168], dark: [18, 16, 20] });
    if (fine) water.bindPointer(document.querySelector("[data-lake-zone]") || lake, { radius: 2.6, maxStrength: 2.2, every: 180, travel: 50 });
    if (!reduce) {
      const swell = () => { if (water.visible && !document.hidden) water.drop(Math.random(), 0.1 + Math.random() * 0.5, 2.5, 0.6); setTimeout(swell, 4500 + Math.random() * 4500); };
      setTimeout(swell, 400);
    }
    window.SeawolfLake = water;
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => { initNav(); initLake(); });
  else { initNav(); initLake(); }
})();
