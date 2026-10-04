/* Seawolf Cove shared behaviour: header (hide on scroll down, mobile sheet)
   and the work-order quote form, which hands off to the visitor's email app.
   Page-local; the scrollcraft engine is untouched. */
(function () {
  "use strict";
  const EMAIL = "info@seawolfcove.com";

  function initBar() {
    const bar = document.querySelector(".bar");
    if (!bar) return;
    let lastY = scrollY;
    addEventListener("scroll", () => {
      const y = scrollY;
      if (y > 140 && y > lastY + 4) bar.classList.add("is-hidden");
      else if (y < lastY - 4 || y < 140) bar.classList.remove("is-hidden");
      lastY = y;
    }, { passive: true });
    bar.addEventListener("focusin", () => bar.classList.remove("is-hidden"));
    /* adding to the bag brings the bag button back into view */
    document.addEventListener("click", (e) => { if (e.target.closest("[data-add]")) bar.classList.remove("is-hidden"); });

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

  /* The quote form never sends anything itself. It writes the email the
     visitor would have written, and their mail app sends it. */
  function initQuote() {
    document.querySelectorAll("form[data-quote]").forEach((form) => {
      const status = form.querySelector(".ticket__status");
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!form.reportValidity()) return;
        const d = new FormData(form);
        const have = d.getAll("have");
        const lines = [
          "Hi Seawolf Cove,",
          "",
          "I'd like a quote for a custom part.",
          "",
          "What it is: " + (d.get("idea") || "").trim(),
          "What I have: " + (have.length ? have.join(", ") : "Not sure yet"),
          "Material: " + (d.get("material") || "Not sure"),
          "Rough size: " + ((d.get("size") || "").trim() || "Not sure"),
          "",
          "Name: " + (d.get("name") || "").trim(),
          "Reply to: " + (d.get("email") || "").trim(),
          "",
          "(I'll attach photos or sketches to this email.)",
        ];
        const subject = "Quote request: " + ((d.get("idea") || "").trim().split(/\s+/).slice(0, 6).join(" ") || "custom part");
        const href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(lines.join("\n"));
        window.location.href = href;
        if (status) status.textContent = "Your email app should open with this ticket filled in. Attach any photos, then send. If nothing opened, email " + EMAIL + " directly.";
        form.dispatchEvent(new CustomEvent("quote:sent", { bubbles: true }));
        if (typeof window.gtag === "function") window.gtag("event", "generate_lead", { lead_source: "quote_form", material: d.get("material") || "not sure" });
      });
    });
  }

  const go = () => { initBar(); initQuote(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
