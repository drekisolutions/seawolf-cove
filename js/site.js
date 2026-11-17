/* Seawolf Cove shared behaviour: header, mobile menu, reveal on scroll and the
   custom quote form. Until the online database is connected, the quote form
   writes the request into the visitor's own email app so files can be attached. */
(function () {
  "use strict";
  const EMAIL = "info@seawolfcove.com";

  function initBar() {
    const bar = document.querySelector(".bar");
    if (!bar) return;
    let lastY = scrollY;
    addEventListener("scroll", () => {
      const y = scrollY;
      bar.classList.toggle("is-scrolled", y > 8);
      if (y > 220 && y > lastY + 6) bar.classList.add("is-hidden");
      else if (y < lastY - 6 || y < 220) bar.classList.remove("is-hidden");
      lastY = y;
    }, { passive: true });
    bar.addEventListener("focusin", () => bar.classList.remove("is-hidden"));
    document.addEventListener("click", (e) => { if (e.target.closest("[data-add],[data-quick-add]")) bar.classList.remove("is-hidden"); });

    const sheet = document.querySelector(".sheet");
    const open = bar.querySelector(".bar__menu");
    if (!sheet || !open) return;
    const close = sheet.querySelector(".sheet__close");
    const set = (on) => {
      sheet.classList.toggle("is-open", on);
      open.setAttribute("aria-expanded", String(on));
      document.documentElement.style.overflow = on ? "hidden" : "";
      (on ? close : open).focus();
    };
    open.addEventListener("click", () => set(true));
    close.addEventListener("click", () => set(false));
    sheet.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
    addEventListener("keydown", (e) => {
      if (!sheet.classList.contains("is-open")) return;
      if (e.key === "Escape") set(false);
      if (e.key === "Tab") {
        const f = [...sheet.querySelectorAll("a, button")];
        const i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
  }

  function initReveal() {
    const els = document.querySelectorAll("[data-reveal]");
    if (!("IntersectionObserver" in window)) { els.forEach((el) => el.classList.add("is-in")); return; }
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { en.target.classList.add("is-in"); io.unobserve(en.target); }
    }), { rootMargin: "0px 0px -8% 0px" });
    els.forEach((el) => io.observe(el));
  }

  function initQuote() {
    document.querySelectorAll("form[data-quote]").forEach((form) => {
      const type = new URLSearchParams(location.search).get("type");
      const sel = form.querySelector('[name="type"]');
      if (type && sel && [...sel.options].some((o) => o.value === type)) sel.value = type;
      const status = form.querySelector(".form__status");
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!form.reportValidity()) return;
        const d = new FormData(form);
        const v = (k, fallback = "Not given") => ((d.get(k) || "").toString().trim() || fallback);
        const have = d.getAll("have");
        const lines = [
          "Hi Seawolf Cove,", "",
          "I'd like a quote for a custom project.", "",
          "Project type: " + v("type"),
          "My idea: " + v("idea"),
          "What I can send: " + (have.length ? have.join(", ") : "Not sure yet"),
          "Measurements: " + v("size"),
          "Quantity: " + v("qty", "1"),
          "Material: " + v("material"),
          "Color: " + v("color"),
          "Needed by: " + v("date", "No rush"), "",
          "Name: " + v("name"),
          "Email: " + v("email"),
          "Phone: " + v("phone"), "",
          "(I've attached any photos, sketches or files to this email.)",
        ];
        const subject = "Quote request: " + v("type") + " from " + v("name");
        location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(lines.join("\n"));
        if (status) status.textContent = "Your email app should open with your request filled in. Attach any photos, sketches or files, then press send. If nothing opened, email " + EMAIL + " directly.";
        if (typeof window.gtag === "function") window.gtag("event", "generate_lead", { lead_source: "quote_form", project_type: v("type") });
      });
    });
  }

  const go = () => { initBar(); initReveal(); initQuote(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
