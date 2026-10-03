// Screenshots of flow sections the act harness does not sample.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const [w, h, tag] = [Number(process.argv[2] || 1440), Number(process.argv[3] || 900), process.argv[4] || "d"];
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const ctx = await b.newContext({ viewport: { width: w, height: h }, reducedMotion: process.argv[5] === "reduce" ? "reduce" : "no-preference" });
await ctx.addInitScript(() => { Element.prototype.requestPointerLock = () => {}; Element.prototype.setPointerCapture = () => {}; });
const p = await ctx.newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => m.type() === "error" && errs.push(m.text()));
await p.goto("http://localhost:4600/", { waitUntil: "networkidle" });
for (const sel of ["#share", "#quote-step", ".shelf", "#quote"]) {
  await p.evaluate((s) => { const el = document.querySelector(s); scrollTo(0, el.getBoundingClientRect().top + scrollY - 40); }, sel);
  await p.waitForTimeout(1600);
  await p.evaluate(() => scrollBy(0, 2)); await p.waitForTimeout(900);
  await p.screenshot({ path: `lab/flow-${tag}-${sel.replace(/\W/g, "")}.png` });
}
console.log("errors:", errs);
await b.close();
