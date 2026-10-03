// Interaction checks in headless Chrome. Pointer lock/capture are disabled.
//   node lab/interact.mjs
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
import { mkdir } from "node:fs/promises";

const BASE = "http://localhost:4600";
const { fileURLToPath } = await import("node:url");
const OUT = fileURLToPath(new URL("./interact/", import.meta.url));
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const noLock = () => { Element.prototype.requestPointerLock = () => {}; Element.prototype.setPointerCapture = () => {}; };
const log = (...a) => console.log(...a);
const errors = [];

/* 1. nav: rest, mid-sweep, settled. Letters must move, then return to 0 */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(noLock);
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/shop.html", { waitUntil: "networkidle" });
  await page.waitForTimeout(3500); // let the idle swell calm a little
  const offs = () => page.$$eval(".wave-nav .ch", (els) => els.map((e) => Math.abs(parseFloat(getComputedStyle(e).getPropertyValue("--dy")) || 0)));
  await page.screenshot({ path: OUT + "nav-1-rest.png", clip: { x: 0, y: 0, width: 1440, height: 90 } });
  await page.mouse.move(120, 40);
  for (let x = 120; x <= 1000; x += 30) { await page.mouse.move(x, 40 + Math.sin(x / 60) * 18); await page.waitForTimeout(12); }
  await page.waitForTimeout(60);
  const mid = await offs();
  await page.screenshot({ path: OUT + "nav-2-sweep.png", clip: { x: 0, y: 0, width: 1440, height: 90 } });
  await page.mouse.move(700, 600);
  await page.waitForTimeout(6000);
  const settled = await offs();
  await page.screenshot({ path: OUT + "nav-3-settled.png", clip: { x: 0, y: 0, width: 1440, height: 90 } });
  log("nav letters max |dy| mid-sweep:", Math.max(...mid).toFixed(2), "px  settled max:", Math.max(...settled).toFixed(2), "px");

  /* cursor states */
  const box = await page.locator(".card").first().boundingBox(); await page.mouse.move(box.x + box.width/2, box.y + 120);
  await page.waitForTimeout(300);
  const st = await page.$eval(".cursor", (c) => c.dataset.state || "(none)");
  log("cursor state over a product card:", st);
  await ctx.close();
}

/* 2. product page: choose options, add to bag, checkout */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(noLock);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/product/bed-frame-bumper.html", { waitUntil: "networkidle" });
  await page.click('label:has(input[name="gap"][value="1 in"])');
  await page.click('label:has(input[name="pack"][value="4"])');
  await page.click("[data-qty-inc]");
  const price = await page.textContent("[data-price]");
  log("bumper 1 in, pack of 4, qty 2 shows:", price.trim());
  await page.click("[data-add]");
  await page.waitForTimeout(600);
  const bagOpen = await page.$eval(".bag", (b) => b.classList.contains("is-open"));
  const line = await page.textContent(".bag__item");
  const total = await page.textContent("[data-bag-total]");
  log("bag open:", bagOpen, "| line:", line.replace(/\s+/g, " ").trim(), "| subtotal:", total);
  await page.screenshot({ path: OUT + "bag.png" });
  const [resp] = await Promise.all([page.waitForResponse((r) => r.url().includes("/api/checkout")), page.click("[data-checkout]")]);
  await page.waitForTimeout(300);
  log("checkout response:", resp.status(), "| message shown:", (await page.textContent(".bag__error")).trim());
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  log("escape closes bag:", !(await page.$eval(".bag", (b) => b.classList.contains("is-open"))));
  await ctx.close();
}

/* 3. phone: water sheet menu */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.tap(".wave-nav__menu");
  await page.waitForTimeout(800);
  await page.screenshot({ path: OUT + "mobile-menu.png" });
  log("mobile sheet open:", await page.$eval(".sea-sheet", (s) => s.classList.contains("is-open")));
  await page.goto(BASE + "/product/can-lid-cover.html", { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: OUT + "mobile-product.png", fullPage: false });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  log("mobile product horizontal overflow px:", overflow);
  await ctx.close();
}

/* 4. every page loads with no console errors and no broken images */
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const bad = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => { if (r.status() >= 400 && !r.url().includes("/api/")) bad.push(r.status() + " " + r.url()); });
  const pages = ["/", "/shop.html", "/custom.html", "/story.html", "/faq.html", "/success.html"];
  const slugs = await (await fetch(BASE + "/data/products.json")).json();
  for (const p of slugs.products) pages.push(`/product/${p.slug}.html`);
  for (const p of pages) {
    await page.goto(BASE + p, { waitUntil: "networkidle" });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } });
    const broken = await page.$$eval("img", (imgs) => imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.src));
    if (broken.length) bad.push(p + " broken: " + broken.join(", "));
  }
  log(`pages checked: ${pages.length} | failed requests / broken images: ${bad.length ? "\n  " + bad.join("\n  ") : "none"}`);
  await ctx.close();
}

log("page errors:", errors.length ? errors : "none");
await browser.close();
