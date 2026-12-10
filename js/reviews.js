/* Product reviews: shows approved reviews and sends new ones for the owner to approve. */
(function () {
  "use strict";
  const sec = document.querySelector("[data-reviews]");
  if (!sec) return;
  const slug = sec.dataset.reviews;
  const list = sec.querySelector(".revs__list");
  const opened = Date.now();
  const fmt = (d) => new Date(d).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  fetch("/api/reviews?slug=" + encodeURIComponent(slug))
    .then((r) => (r.ok ? r.json() : { reviews: [] }))
    .catch(() => ({ reviews: [] }))
    .then(({ reviews }) => {
      list.innerHTML = "";
      if (!reviews || !reviews.length) {
        list.innerHTML = '<p class="muted">No reviews yet. Bought this one? We\'d love to hear how it\'s working for you.</p>';
        return;
      }
      const avg = reviews.reduce((s, r) => s + r.rating, 0) / reviews.length;
      const head = document.createElement("p");
      head.className = "revs__avg";
      head.innerHTML = '<span class="stars" aria-hidden="true"></span> <strong></strong> <span class="muted"></span>';
      head.querySelector(".stars").textContent = "★".repeat(Math.round(avg));
      head.querySelector("strong").textContent = avg.toFixed(1) + " out of 5";
      head.querySelector(".muted").textContent = "from " + reviews.length + (reviews.length > 1 ? " reviews" : " review");
      list.appendChild(head);
      for (const r of reviews) {
        const fig = document.createElement("figure");
        fig.className = "review";
        fig.innerHTML = '<div class="stars" role="img"></div><blockquote></blockquote><figcaption></figcaption>';
        const stars = fig.querySelector(".stars");
        stars.textContent = "★".repeat(r.rating);
        stars.setAttribute("aria-label", r.rating + " out of 5 stars");
        fig.querySelector("blockquote").textContent = (r.title ? r.title + ". " : "") + r.body;
        fig.querySelector("figcaption").textContent = r.name + ", " + fmt(r.created_at);
        if (r.photos && r.photos.length) {
          const row = document.createElement("div");
          row.className = "review__photos";
          r.photos.forEach((u, i) => {
            const a = document.createElement("a");
            a.href = u; a.target = "_blank"; a.rel = "noopener";
            const im = document.createElement("img");
            im.src = u; im.loading = "lazy"; im.alt = "Photo " + (i + 1) + " from " + r.name + "'s review";
            a.appendChild(im);
            row.appendChild(a);
          });
          fig.insertBefore(row, fig.querySelector("figcaption"));
        }
        if (r.owner_reply) {
          const p = document.createElement("p");
          p.className = "review__reply";
          p.textContent = "Seawolf Cove: " + r.owner_reply;
          fig.appendChild(p);
        }
        list.appendChild(fig);
      }
    });

  const form = sec.querySelector("form[data-review]");
  if (!form) return;
  const status = form.querySelector(".form__status");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const d = new FormData(form);
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    status.style.color = "";
    status.textContent = "Sending…";
    try {
      const res = await fetch("/api/reviews", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, name: d.get("name"), email: d.get("email"), rating: d.get("rating"), body: d.get("body"), website: d.get("website"), t: Date.now() - opened }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || "Something went wrong. Please try again.");
      form.reset();
      status.textContent = "Thank you! Your review will appear once we've had a look at it.";
    } catch (err) {
      status.style.color = "var(--sc-bad)";
      status.textContent = err.message;
    } finally { btn.disabled = false; }
  });
})();
