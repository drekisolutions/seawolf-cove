/* "Leave a review" page: star rating, first name + last initial, review text and optional photos.
   Each photo is shrunk to a ~1600 px JPEG in the browser (this also drops any GPS data stored in it),
   then the review is sent to /api/reviews and the photos are uploaded straight to private storage.
   Reviews wait for the owner to approve them. */
(function () {
  "use strict";
  const form = document.querySelector("form[data-leave-review]");
  if (!form) return;

  const EMAIL = form.dataset.email || "info@seawolfcove.com";
  form.noValidate = true; // we show our own message for the stars, then the browser's for the other fields
  const MAX_PHOTOS = 4, MAX_INPUT_BYTES = 30 * 1024 * 1024, MAX_OUT_BYTES = 5 * 1024 * 1024;
  const opened = Date.now();
  const status = form.querySelector(".form__status");
  const submit = form.querySelector('[type="submit"]');
  const input = form.querySelector(".drop__input");
  const drop = form.querySelector(".drop");
  const thumbs = form.querySelector(".thumbs");
  let photos = []; // { blob, url }
  let busy = 0;    // photos still being shrunk

  const say = (msg, bad) => { status.textContent = msg; status.style.color = bad ? "var(--sc-bad)" : ""; };

  /* ---------------------------------------------------------- photos -- */
  function decode(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file).catch(() => viaImg(file));
    }
    return viaImg(file);
  }
  function viaImg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
      img.src = url;
    });
  }
  async function shrink(file) {
    const src = await decode(file);
    const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
    if (!w || !h) throw new Error("decode");
    for (const [edge, quality] of [[1600, 0.85], [1200, 0.75], [900, 0.7]]) {
      const scale = Math.min(1, edge / Math.max(w, h));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(w * scale));
      c.height = Math.max(1, Math.round(h * scale));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff"; // transparent PNGs would turn black as JPEG
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(src, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", quality));
      if (blob && blob.size <= MAX_OUT_BYTES) { if (src.close) src.close(); return blob; }
    }
    throw new Error("size");
  }

  function renderThumbs() {
    thumbs.innerHTML = "";
    photos.forEach((p, i) => {
      const li = document.createElement("li");
      li.innerHTML = '<img alt=""><button type="button" aria-label="Remove photo"></button><span class="drop__bar"><i></i></span>';
      li.querySelector("img").src = p.url;
      li.querySelector("img").alt = "Photo " + (i + 1) + " of your review";
      li.querySelector("button").textContent = "×";
      li.querySelector("button").addEventListener("click", () => { URL.revokeObjectURL(p.url); photos.splice(i, 1); renderThumbs(); });
      thumbs.appendChild(li);
    });
  }

  async function addPhotos(fileList) {
    const files = [...fileList];
    for (const f of files) {
      if (photos.length + busy >= MAX_PHOTOS) { say("Up to " + MAX_PHOTOS + " photos, please.", true); break; }
      if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name)) { say(f.name + " isn't a photo.", true); continue; }
      if (f.size > MAX_INPUT_BYTES) { say(f.name + " is over 30 MB. Please pick a smaller photo.", true); continue; }
      busy++;
      submit.disabled = true;
      say("Getting your photo ready…");
      try {
        const blob = await shrink(f);
        photos.push({ blob, url: URL.createObjectURL(blob) });
        say("");
      } catch (err) {
        say("We couldn't read that photo. A JPG or PNG usually works.", true);
      } finally {
        busy--;
        if (!busy) submit.disabled = false;
        renderThumbs();
      }
    }
  }

  input.addEventListener("change", () => { addPhotos(input.files); input.value = ""; });
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("is-over"); }));
  ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove("is-over")));
  drop.addEventListener("drop", (e) => { e.preventDefault(); addPhotos(e.dataTransfer.files); });

  // A link like /leave-a-review?item=can-lid-cover pre-selects that item (ignored if it isn't in the list).
  const item = form.querySelector('[name="slug"]');
  const wanted = new URLSearchParams(location.search).get("item");
  if (item && wanted && [...item.options].some((o) => o.value === wanted)) item.value = wanted;

  // The last initial is one letter, shown capitalised.
  const last = form.querySelector('[name="last_initial"]');
  last.addEventListener("input", () => { last.value = last.value.replace(/[^\p{L}]/gu, "").slice(0, 1).toUpperCase(); });

  /* ---------------------------------------------------------- upload -- */
  function upload(blob, url, li) {
    return new Promise((resolve) => {
      if (!url) { if (li) li.classList.add("is-failed"); return resolve(false); }
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", url);
      xhr.setRequestHeader("Content-Type", "image/jpeg");
      xhr.setRequestHeader("x-upsert", "false");
      const bar = li && li.querySelector(".drop__bar i");
      xhr.upload.onprogress = (e) => { if (bar && e.lengthComputable) bar.style.width = Math.round((e.loaded / e.total) * 100) + "%"; };
      xhr.onload = () => { const ok = xhr.status >= 200 && xhr.status < 300; if (li) li.classList.add(ok ? "is-done" : "is-failed"); resolve(ok); };
      xhr.onerror = () => { if (li) li.classList.add("is-failed"); resolve(false); };
      xhr.send(blob);
    });
  }

  /* ---------------------------------------------------------- submit -- */
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (busy) return say("One moment, your photo is still being prepared.");
    if (!form.querySelector('[name="rating"]:checked')) {
      say("Please choose a star rating.", true);
      return form.querySelector(".rate__stars input").focus();
    }
    if (!form.reportValidity()) return;
    const d = new FormData(form);
    const body = {
      slug: (d.get("slug") || "").toString() || undefined,
      first_name: (d.get("first_name") || "").toString().trim(),
      last_initial: (d.get("last_initial") || "").toString().trim(),
      rating: d.get("rating"),
      body: (d.get("body") || "").toString().trim(),
      website: d.get("website") || "",
      t: Date.now() - opened,
      photos: photos.map((p, i) => ({ name: "photo-" + (i + 1) + ".jpg", size: p.blob.size, type: "image/jpeg" })),
    };
    submit.disabled = true;
    say("Sending…");
    let res, out = {};
    try {
      res = await fetch("/api/reviews", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      out = await res.json().catch(() => ({}));
    } catch (err) { out = { unavailable: true }; }
    if (!res || !res.ok) {
      submit.disabled = false;
      return say(out.unavailable || !res
        ? "We couldn't send that just now. Please try again in a minute, or email it to " + EMAIL + "."
        : out.error || "Something went wrong. Please try again.", true);
    }

    const items = [...thumbs.children];
    let failed = 0;
    const links = out.uploads || [];
    for (const [i, p] of photos.entries()) {
      say("Uploading photo " + (i + 1) + " of " + photos.length + "…");
      if (!(await upload(p.blob, links[i] && links[i].url, items[i]))) failed++;
    }
    if (typeof window.gtag === "function") window.gtag("event", "review_submitted", { rating: Number(body.rating), photos: photos.length });

    form.classList.add("is-sent");
    const done = document.createElement("div");
    done.className = "sent";
    done.setAttribute("role", "status");
    done.innerHTML = "<h2>Thank you, <span></span>!</h2><p>Your review is in. We'll read it, and it will appear on the site after a quick look.</p><p><a class=\"btn btn--ghost\" href=\"/shop\">Browse the shop</a></p>";
    done.querySelector("span").textContent = body.first_name;
    if (failed) {
      const w = document.createElement("p");
      w.className = "sent__warn";
      w.textContent = failed + (failed > 1 ? " photos" : " photo") + " didn't upload. Your review is saved. If you'd like the " + (failed > 1 ? "photos" : "photo") + " included, please email " + (failed > 1 ? "them" : "it") + " to " + EMAIL + ".";
      done.insertBefore(w, done.lastChild);
    }
    photos.forEach((p) => URL.revokeObjectURL(p.url));
    form.replaceWith(done);
    done.scrollIntoView({ behavior: "smooth", block: "center" });
  });
})();
