/* Seawolf Cove shared behaviour: header, mobile menu, reveal on scroll and the
   custom quote form, which saves the request online and uploads files straight to
   private storage (falls back to the visitor's email app if that is unavailable). */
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
      const opened = Date.now();
      const type = new URLSearchParams(location.search).get("type");
      const sel = form.querySelector('[name="type"]');
      if (type && sel && [...sel.options].some((o) => o.value === type)) sel.value = type;
      const status = form.querySelector(".form__status");
      const submit = form.querySelector('[type="submit"]');
      const input = form.querySelector(".drop__input");
      const drop = form.querySelector(".drop");
      const list = form.querySelector(".drop__list");
      let files = [];
      const MAX = 10, MAX_BYTES = 50 * 1024 * 1024;
      const size = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB");
      const say = (msg, bad) => { if (status) { status.textContent = msg; status.style.color = bad ? "var(--sc-bad)" : ""; } };

      function render() {
        if (!list) return;
        list.innerHTML = "";
        files.forEach((f, i) => {
          const li = document.createElement("li");
          li.innerHTML = '<span class="drop__name"></span><span class="drop__size"></span><span class="drop__bar"><i></i></span><button type="button" aria-label="Remove">&times;</button>';
          li.querySelector(".drop__name").textContent = f.name;
          li.querySelector(".drop__size").textContent = size(f.size);
          li.querySelector("button").addEventListener("click", () => { files.splice(i, 1); render(); });
          list.appendChild(li);
        });
      }
      function add(fileList) {
        for (const f of fileList) {
          if (files.length >= MAX) { say("Up to " + MAX + " files. You can email more later.", true); break; }
          if (f.size > MAX_BYTES) { say(f.name + " is over 50 MB. Please email it or send a link.", true); continue; }
          if (!files.some((x) => x.name === f.name && x.size === f.size)) files.push(f);
        }
        render();
      }
      if (input) input.addEventListener("change", () => { add(input.files); input.value = ""; });
      if (drop) {
        ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
        ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("is-over")));
        drop.addEventListener("drop", (e) => { e.preventDefault(); add(e.dataTransfer.files); });
      }

      function upload(file, url, li) {
        return new Promise((resolve) => {
          const xhr = new XMLHttpRequest();
          xhr.open("PUT", url);
          xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
          xhr.setRequestHeader("x-upsert", "false");
          const bar = li && li.querySelector(".drop__bar i");
          xhr.upload.onprogress = (e) => { if (bar && e.lengthComputable) bar.style.width = Math.round((e.loaded / e.total) * 100) + "%"; };
          xhr.onload = () => { const ok = xhr.status >= 200 && xhr.status < 300; if (li) li.classList.add(ok ? "is-done" : "is-failed"); resolve(ok); };
          xhr.onerror = () => { if (li) li.classList.add("is-failed"); resolve(false); };
          xhr.send(file);
        });
      }

      function mailtoFallback(d, v) {
        const have = d.getAll("have");
        const lines = [
          "Hi Seawolf Cove,", "", "I'd like a quote for a custom project.", "",
          "Project type: " + v("type"), "My idea: " + v("idea"),
          "What I can send: " + (have.length ? have.join(", ") : "Not sure yet"),
          "Measurements: " + v("size"), "Quantity: " + v("qty", "1"), "Material: " + v("material"),
          "Color: " + v("color"), "Needed by: " + v("date", "No rush"), "",
          "Name: " + v("name"), "Email: " + v("email"), "Phone: " + v("phone"), "",
          "(I've attached any photos, sketches or files to this email.)",
        ];
        location.href = "mailto:" + EMAIL + "?subject=" + encodeURIComponent("Quote request: " + v("type") + " from " + v("name")) + "&body=" + encodeURIComponent(lines.join("\n"));
        say("Your email app should open with your request filled in. Attach any files, then press send. If nothing opened, email " + EMAIL + " directly.");
      }

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!form.reportValidity()) return;
        const d = new FormData(form);
        const v = (k, fallback = "Not given") => ((d.get(k) || "").toString().trim() || fallback);
        const body = {
          name: v("name", ""), email: v("email", ""), phone: v("phone", ""), type: v("type", ""), idea: v("idea", ""),
          have: d.getAll("have"), size: v("size", ""), qty: v("qty", "1"), date: v("date", ""), material: v("material", ""),
          color: v("color", ""), website: v("website", ""), t: Date.now() - opened,
          files: files.map((f) => ({ name: f.name, size: f.size, type: f.type })),
        };
        submit.disabled = true;
        say(files.length ? "Sending your request…" : "Sending…");
        let res, out = {};
        try {
          res = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
          out = await res.json().catch(() => ({}));
        } catch (err) { out = { unavailable: true }; }
        if (!res || !res.ok) {
          submit.disabled = false;
          if (out.unavailable || !res) return mailtoFallback(d, v);
          return say(out.error || "Something went wrong. Please try again.", true);
        }
        const items = list ? [...list.children] : [];
        let failed = 0;
        for (const [i, u] of (out.uploads || []).entries()) {
          say("Uploading " + (i + 1) + " of " + out.uploads.length + ": " + u.name);
          if (!(await upload(files[i], u.url, items[i]))) failed++;
        }
        if (typeof window.gtag === "function") window.gtag("event", "generate_lead", { lead_source: "quote_form", project_type: body.type });
        form.classList.add("is-sent");
        const done = document.createElement("div");
        done.className = "sent";
        done.setAttribute("role", "status");
        done.innerHTML = "<h2>Thank you! Request <span></span> is in.</h2><p>We'll read it and reply to <strong></strong> with any questions or a quote. Nothing is made or charged until you approve it.</p>";
        done.querySelector("span").textContent = out.number;
        done.querySelector("strong").textContent = body.email;
        if (failed) {
          const p = document.createElement("p");
          p.className = "sent__warn";
          p.textContent = failed + (failed > 1 ? " files" : " file") + " didn't upload. Please email " + (failed > 1 ? "them" : "it") + " to " + EMAIL + " with your request number.";
          done.appendChild(p);
        }
        form.replaceWith(done);
        done.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  const go = () => { initBar(); initReveal(); initQuote(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
