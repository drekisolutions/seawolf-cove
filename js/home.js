/* Seawolf Cove home. Page-local choreography on top of the scrollcraft engine:
   - bench: hero planes driven by their own progress and the pointer
   - the work order: stations stamped as their moment lands (the signature)
   - design & approve: sketch, model, part, then the orbit clip under the hand
   - close: the stamped ticket tears away to a blank one (the form)
   The engine is untouched. */
(function () {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
  const mobile = matchMedia("(max-width: 860px)").matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ramp = (v, a, b) => clamp((v - a) / (b - a));
  const ease = (x) => 1 - Math.pow(1 - x, 3);

  /* pinned progress, measured the way the engine measures it */
  const pinP = (el) => {
    const r = el.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - innerHeight));
  };

  /* ------------------------------------------------------------ stamps --- */
  const order = document.querySelector(".order");
  const stamped = new Set();
  function stamp(key) {
    if (!order || stamped.has(key)) return;
    stamped.add(key);
    const s = order.querySelector(`[data-stamp="${key}"]`);
    if (!s) return;
    s.style.setProperty("--r", (Math.random() * 14 - 9).toFixed(1) + "deg");
    s.classList.add("is-on");
    const li = s.closest("li");
    li.style.setProperty("--r", (Math.random() * 10 - 6).toFixed(1) + "deg");
    li.classList.add("is-stamped");
    li.classList.remove("is-thud"); void li.offsetWidth; li.classList.add("is-thud");
  }

  /* where the visitor is: one station current at a time */
  const links = order ? [...order.querySelectorAll("a")] : [];
  const stations = links.map((a) => document.querySelector(a.getAttribute("href")));
  function current() {
    let cur = -1;
    stations.forEach((s, i) => { if (s && s.getBoundingClientRect().top < innerHeight * 0.55) cur = i; });
    links.forEach((a, i) => { if (i === cur) a.setAttribute("aria-current", "step"); else a.removeAttribute("aria-current"); });
  }

  /* flow stations stamp once they are properly read, pinned ones from p */
  const stampWhen = { share: 0.42, quote: 0.5, print: 0.45, ship: 0.5 };
  function flowStamps() {
    for (const key of ["share", "quote"]) {
      if (stamped.has(key)) continue;
      const el = document.querySelector(`[data-station="${key}"]`);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.top < innerHeight * (1 - stampWhen[key]) && r.bottom > 0) stamp(key);
    }
  }

  /* ------------------------------------------------------------- bench --- */
  const bench = document.querySelector("[data-bench]");
  const benchAct = bench && bench.closest("[data-sc-act]");
  let mx = 0, tmx = 0;
  if (bench && fine && !reduce) {
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") tmx = (e.clientX / innerWidth - 0.5) * 2; }, { passive: true });
  }

  /* the printer in the window prints while the hero is on screen. Ambient,
     not scroll-driven; skipped for reduced motion and data saver */
  const live = document.querySelector(".bench__live");
  const saveData = navigator.connection && navigator.connection.saveData;
  if (live && !reduce && !saveData) {
    let started = false;
    const start = () => {
      if (started) return; started = true;
      live.src = mobile ? live.dataset.srcMobile : live.dataset.src;
      live.addEventListener("playing", () => live.classList.add("is-on"));
      /* the job finishes, sits a moment, then the part dissolves back to the
         empty plate (the still underneath) and the next job starts */
      live.addEventListener("ended", () => {
        setTimeout(() => {
          live.classList.remove("is-on");
          setTimeout(() => { live.currentTime = 0; if (onScreen) live.play().catch(() => {}); }, 900);
        }, 1600);
      });
    };
    let onScreen = false;
    new IntersectionObserver((es) => {
      onScreen = es[0].isIntersecting;
      if (onScreen) { start(); if (live.ended) { live.classList.remove("is-on"); live.currentTime = 0; } live.play().catch(() => {}); }
      else live.pause();
    }, { threshold: 0.05 }).observe(live.closest("[data-bench]"));
  }

  /* ------------------------------------------------------------- morph --- */
  const morph = document.querySelector("[data-morph]");
  const video = morph && morph.querySelector(".morph__video");
  let vReady = false, vTarget = 0, vSeeking = false;
  function loadVideo() {
    if (!video || reduce || video.dataset.loaded) return;
    video.dataset.loaded = "1";
    const src = mobile ? video.dataset.srcMobile : video.dataset.src;
    /* fetched as a blob so seeking never depends on HTTP range support */
    fetch(src).then((r) => r.blob()).then((b) => {
      video.src = URL.createObjectURL(b);
      video.addEventListener("loadeddata", () => { vReady = true; }, { once: true });
      video.addEventListener("seeked", () => { vSeeking = false; if (morph.dataset.phase === "part") video.classList.add("is-live"); });
      video.load();
    }).catch(() => {});
  }
  if (morph) {
    new IntersectionObserver((es) => { if (es[0].isIntersecting) loadVideo(); }, { rootMargin: "150% 0px" }).observe(morph);
  }
  function drawMorph() {
    const r = morph.getBoundingClientRect();
    if (r.bottom < -innerHeight || r.top > innerHeight * 2) return;
    const p = pinP(morph);
    const dd = ease(ramp(p, 0.03, 0.26));
    const m1 = ramp(p, 0.30, 0.47);
    const m2 = ramp(p, 0.50, 0.60);
    const s = morph.style;
    s.setProperty("--dd", dd.toFixed(4));
    s.setProperty("--m1", m1.toFixed(4));
    s.setProperty("--m2", m2.toFixed(4));
    const phase = m2 >= 1 ? "part" : m1 > 0.5 ? "cad" : "sketch";
    if (morph.dataset.phase !== phase) morph.dataset.phase = phase;
    if (p >= 0.52) stamp("design");
    /* the clip starts on the part frame and keeps turning through the exit
       slide, so it never freezes while the stage leaves (clip time != cue time) */
    if (video && vReady) {
      const life = clamp((innerHeight - r.top) / (r.height + innerHeight));
      const startLife = (innerHeight + 0.58 * (r.height - innerHeight)) / (r.height + innerHeight);
      const tt = ramp(life, startLife, 1) * (video.duration - 0.05);
      vTarget = Number.isFinite(tt) ? tt : 0;
      if (m2 < 1) video.classList.remove("is-live");
    }
  }
  function stepVideo() {
    if (!video || !vReady || vSeeking) return;
    const cur = video.currentTime;
    const next = cur + (vTarget - cur) * 0.2;
    if (Math.abs(next - cur) < (mobile ? 0.02 : 0.008)) return;
    vSeeking = true;
    video.currentTime = next;
  }

  /* -------------------------------------------------------------- ship --- */
  const ship = document.querySelector('[data-station="ship"]');
  const print = document.querySelector('[data-station="print"]');

  /* -------------------------------------------------------------- loop --- */
  function frame() {
    if (bench && benchAct) {
      const r = benchAct.getBoundingClientRect();
      if (r.bottom > 0) {
        bench.style.setProperty("--hp", reduce ? "0" : pinP(benchAct).toFixed(4));
        mx += (tmx - mx) * 0.06;
        bench.style.setProperty("--mx", mx.toFixed(4));
      }
    }
    if (morph) drawMorph();
    stepVideo();
    if (print && pinP(print) >= stampWhen.print) stamp("print");
    if (ship && pinP(ship) >= stampWhen.ship) stamp("ship");
    flowStamps();
    current();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  /* ------------------------------------------------------------- close --- */
  const pad = document.querySelector(".close__pad");
  if (pad) {
    const tear = () => {
      ["share", "quote", "design", "print", "ship"].forEach(stamp);
      pad.classList.add("is-torn");
    };
    pad.addEventListener("focusin", tear);
    pad.addEventListener("pointerdown", tear);
    new IntersectionObserver((es, io) => {
      if (es[0].isIntersecting) { setTimeout(tear, reduce ? 0 : 450); io.disconnect(); }
    }, { threshold: 0.45 }).observe(pad);
  }
})();
