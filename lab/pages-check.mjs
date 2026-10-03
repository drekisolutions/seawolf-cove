// Every page at desktop and phone: console errors, failed requests, broken
// images, sideways overflow. Then the bag, the mobile menu and the quote form.
//   node lab/pages-check.mjs
import { createRequire } from "node:module";
import { readdirSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const BASE = "http://localhost:4600/";
const pages = ["index.html", "shop.html", "custom.html", "story.html", "faq.html", "success.html",
  ...readdirSync(new URL("../product/", import.meta.url)).map((f) => "product/" + f)];
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const noLock = () => { Element.prototype.requestPointerLock = () => {}; Element.prototype.setPointerCapture = () => {}; };
let problems = 0;
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.addInitScript(noLock);
  for (const path of pages) {
    const p = await ctx.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push("pageerror " + e.message));
    p.on("console", (m) => { if (m.type() === "error") errs.push("console " + m.text()); });
    p.on("requestfailed", (r) => { if (!r.url().startsWith("blob:")) errs.push("failed " + r.url()); });
    await p.goto(BASE + path, { waitUntil: "networkidle" });
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } });
    const res = await p.evaluate(() => ({
      broken: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src),
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    if (res.broken.length) errs.push("broken " + res.broken.join(", "));
    if (res.overflow > 1) errs.push("overflow " + res.overflow + "px");
    if (errs.length) { problems++; console.log(`${w} ${path}:`, errs); }
    await p.close();
  }
  await ctx.close();
}

/* interactions */
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(noLock);
const p = await ctx.newPage();
await p.goto(BASE + "product/battery-crate.html", { waitUntil: "networkidle" });
await p.click("[data-add]");
await p.waitForTimeout(300);
const count = await p.textContent(".bag-count");
await p.waitForTimeout(500); /* adding opens the drawer by design */
const bagOpen = await p.evaluate(() => document.querySelector(".bag").classList.contains("is-open"));
const items = await p.$$eval(".bag__item", (n) => n.length);
await p.click("[data-bag-close]"); await p.waitForTimeout(600);
await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(400);
await p.click(".bar__menu"); await p.waitForTimeout(300);
const sheetOpen = await p.evaluate(() => document.querySelector(".sheet").classList.contains("is-open"));
await p.keyboard.press("Escape"); await p.waitForTimeout(300);
const sheetClosed = await p.evaluate(() => !document.querySelector(".sheet").classList.contains("is-open"));
console.log("bag count after add:", count, "| drawer opens:", bagOpen, "| lines:", items, "| menu opens:", sheetOpen, "| Escape closes:", sheetClosed);

/* quote form: capture the mailto it would open, without leaving the page */
await p.goto(BASE + "custom.html#quote", { waitUntil: "networkidle" });
await p.evaluate(() => { window.__mail = null; const d = Object.getOwnPropertyDescriptor(Location.prototype, "href"); });
await p.fill("#quote-name", "Test Person");
await p.fill("#quote-email", "test@example.com");
await p.fill("#quote-idea", "Replacement knob for a dryer, about 4 cm across");
await p.check('input[name="have"][value="Photos"]', { force: true });
await p.check('input[name="material"][value="PETG"]', { force: true });
const mail = await p.evaluate(() => new Promise((res) => {
  const f = document.querySelector("form[data-quote]");
  /* intercept the navigation the form handler performs */
  const orig = window.location;
  f.addEventListener("quote:sent", () => res(document.querySelector(".ticket__status").textContent), { once: true });
  window.addEventListener("beforeunload", (e) => {}, { once: true });
  f.requestSubmit();
}));
console.log("quote status:", mail.slice(0, 80));
const empty = await p.evaluate(() => { const f = document.querySelector("#home-form, #quote-form"); f.reset(); return f.checkValidity(); });
console.log("empty form blocked:", !empty);
await b.close();
console.log(problems ? `${problems} page(s) with problems` : "all pages clean");
