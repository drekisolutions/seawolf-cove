import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const OUT = fileURLToPath(new URL("./interact/", import.meta.url));
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { Element.prototype.requestPointerLock = () => {}; Element.prototype.setPointerCapture = () => {}; });
const page = await ctx.newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
await page.goto("http://localhost:4600/", { waitUntil: "networkidle" });
await page.evaluate(() => document.documentElement.style.scrollBehavior = "auto");
for (const [i, f] of [[1, 0.25], [2, 0.55], [3, 0.85]].entries()) {
  await page.evaluate((f) => { const s = document.querySelector("#layers"); scrollTo(0, s.offsetTop + (s.offsetHeight - innerHeight) * f); }, f[1]);
  await page.waitForTimeout(1200);
  if (i === 1) { await page.mouse.move(900, 300); await page.mouse.move(1000, 380, { steps: 8 }); await page.waitForTimeout(600); }
  await page.screenshot({ path: OUT + `layers-${f[0]}.png` });
}
/* ripple frequency: count drops in the nav over 10s of idle + a 1.5s sweep */
await page.goto("http://localhost:4600/shop.html", { waitUntil: "networkidle" });
const n = await page.evaluate(async () => {
  let drops = 0; const R = window.SeawolfRipples.prototype, orig = R.drop;
  R.drop = function (...a) { drops++; return orig.apply(this, a); };
  await new Promise((r) => setTimeout(r, 10000)); const idle = drops; drops = 0;
  return { idle10s: idle, get sweep() { return drops; } };
});
await page.mouse.move(120, 40);
const before = await page.evaluate(() => 0);
await page.evaluate(() => { const R = window.SeawolfRipples.prototype; window.__d = 0; const o = R.drop; R.drop = function (...a) { window.__d++; return o.apply(this, a); }; });
for (let x = 120; x <= 1000; x += 20) { await page.mouse.move(x, 40); await page.waitForTimeout(16); }
const sweep = await page.evaluate(() => window.__d);
const dy = await page.$$eval(".wave-nav .ch", (els) => Math.max(...els.map((e) => Math.abs(parseFloat(getComputedStyle(e).getPropertyValue("--dy")) || 0))));
console.log("idle drops in 10s:", n.idle10s, "| drops during a 0.7s sweep across the bar:", sweep, "| max letter offset:", dy.toFixed(2), "px | errors:", errs.length ? errs : "none");
await b.close();
