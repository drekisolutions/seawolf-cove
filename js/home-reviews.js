/* Home page: puts the newest approved reviews from the Leave a Review page (with their photos)
   in front of the Etsy reviews that are already on the page. If there are none, or the request
   fails, the page stays exactly as it was built. */
(function () {
  "use strict";
  const grid = document.querySelector("[data-site-reviews]");
  if (!grid) return;
  let names = {};
  try { names = JSON.parse(grid.dataset.products || "{}"); } catch (e) { /* no product names, no links */ }
  const fmt = (d) => new Date(d).toLocaleDateString("en-US", { month: "long", year: "numeric" });

  fetch("/api/reviews?limit=3")
    .then((r) => (r.ok ? r.json() : { reviews: [] }))
    .catch(() => ({ reviews: [] }))
    .then(({ reviews }) => {
      if (!reviews || !reviews.length) return;
      // Newest first, ahead of the Etsy reviews. Built from text nodes only, so a review can't inject markup.
      // (No data-reveal here: those cards are only shown by the scroll observer, which has already run.)
      const frag = document.createDocumentFragment();
      for (const r of reviews) {
        const fig = document.createElement("figure");
        fig.className = "review";
        fig.innerHTML = '<div class="stars" role="img"></div><blockquote></blockquote><figcaption></figcaption>';
        const stars = fig.querySelector(".stars");
        stars.textContent = "★".repeat(r.rating);
        stars.setAttribute("aria-label", r.rating + " out of 5 stars");
        fig.querySelector("blockquote").textContent = (r.title ? r.title + ". " : "") + r.body;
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
        const cap = fig.querySelector("figcaption");
        cap.textContent = r.name + ", " + fmt(r.created_at);
        if (r.product_slug && names[r.product_slug]) {
          cap.appendChild(document.createTextNode(" · "));
          const a = document.createElement("a");
          a.href = "/product/" + encodeURIComponent(r.product_slug);
          a.textContent = names[r.product_slug];
          cap.appendChild(a);
        }
        frag.appendChild(fig);
      }
      grid.insertBefore(frag, grid.firstChild); // up to 3 new + 3 Etsy = two tidy rows
    });
})();
